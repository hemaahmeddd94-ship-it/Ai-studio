import { and, desc, eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth-session";
import {
  AppSpecSchema,
  RefinementRequestSchema,
  checkAppSpecCompatibility,
} from "@/lib/app-spec";
import { withUserContext } from "@/lib/db";
import {
  appVersions,
  projects,
  records,
} from "@/lib/db/schema";
import { getAppSpecProvider } from "@/lib/generation/provider";
import { GoogleRateLimitError } from "@/lib/generation/google-retry";
import { reportOperationalError } from "@/lib/operational";
import { readJsonBody } from "@/lib/read-json";
import { reserveGeneration, settleGeneration } from "@/lib/usage";

type RouteContext = { params: Promise<{ projectId: string }> };
export const maxDuration = 30;

const saveVersionSchema = z
  .object({
    spec: AppSpecSchema,
    expectedVersion: z.number().int().min(1),
  })
  .strict();

export async function POST(request: Request, context: RouteContext) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in to refine this app." }, { status: 401 });
  }

  const { projectId } = await context.params;
  const body = await readJsonBody(request, 16_384);
  if (!body.ok) {
    return NextResponse.json({ error: body.message }, { status: body.status });
  }
  const parsed = RefinementRequestSchema.safeParse(body.value);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Enter a refinement request between 8 and 1,200 characters." },
      { status: 400 },
    );
  }

  const current = await withUserContext(user.id, async (transaction) => {
    const [project] = await transaction
      .select({ id: projects.id })
      .from(projects)
      .where(eq(projects.id, projectId))
      .limit(1);
    if (!project) {
      return null;
    }
    const [version] = await transaction
      .select({ version: appVersions.version, spec: appVersions.spec })
      .from(appVersions)
      .where(eq(appVersions.projectId, projectId))
      .orderBy(desc(appVersions.version))
      .limit(1);
    const spec = AppSpecSchema.safeParse(version?.spec);
    if (!version || !spec.success) {
      throw new Error("The active app specification is invalid.");
    }
    const savedRecords = await transaction
      .select({ data: records.data })
      .from(records)
      .where(eq(records.projectId, projectId));
    return { version: version.version, spec: spec.data, records: savedRecords };
  });
  if (!current) {
    return NextResponse.json({ error: "Project not found." }, { status: 404 });
  }

  let provider;
  try {
    provider = getAppSpecProvider();
  } catch (error) {
    reportOperationalError("application", error);
    return NextResponse.json(
      { error: "App refinement is not configured. Add a Gemini API key." },
      { status: 503 },
    );
  }

  let reservation;
  try {
    reservation = await reserveGeneration(user.id, provider.modelId);
  } catch (error) {
    reportOperationalError("database", error);
    return NextResponse.json(
      { error: "Usage limits are temporarily unavailable." },
      { status: 503 },
    );
  }
  if (!reservation.ok) {
    if (reservation.reason === "global_budget") {
      reportOperationalError("ai_budget");
    }
    return NextResponse.json(
      {
        error:
          reservation.reason === "user_quota"
            ? "You have reached this month's 30 AI requests."
            : reservation.reason === "failed_attempt_limit"
              ? "Too many unsuccessful or in-progress AI requests this month. Please wait before trying again."
              : "AI Studio has reached its daily generation budget. Try again tomorrow.",
      },
      { status: 429 },
    );
  }

  try {
    const generated = await provider.refine(current.spec, parsed.data.prompt);
    const spec = AppSpecSchema.parse(generated.spec);
    await settleGeneration({
      userId: user.id,
      eventId: reservation.eventId,
      day: reservation.day,
      reservedCostUsd: reservation.reservedCostUsd,
      status: "completed",
      promptTokens: generated.promptTokens,
      completionTokens: generated.completionTokens,
    });
    const compatibility = checkAppSpecCompatibility(
      current.spec,
      spec,
      current.records.map((record) => record.data),
    );
    return NextResponse.json({
      spec,
      expectedVersion: current.version,
      ...compatibility,
    });
  } catch (error) {
    const rateLimited = error instanceof GoogleRateLimitError;
    reportOperationalError(rateLimited ? "gemini_rate_limit" : "application", error);
    try {
      await settleGeneration({
        userId: user.id,
        eventId: reservation.eventId,
        day: reservation.day,
        reservedCostUsd: reservation.reservedCostUsd,
        status: "failed",
        releaseReservation: rateLimited,
      });
    } catch (settlementError) {
      reportOperationalError("database", settlementError);
    }
    return NextResponse.json(
      {
        error: rateLimited
          ? "Gemini is temporarily rate-limited. Please wait a minute and try again."
          : "The refinement could not be generated. Your saved app is unchanged.",
      },
      {
        status: rateLimited ? 429 : 502,
        ...(rateLimited ? { headers: { "Retry-After": "60" } } : {}),
      },
    );
  }
}

export async function PUT(request: Request, context: RouteContext) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in to save this app version." }, { status: 401 });
  }

  const body = await readJsonBody(request, 16_384);
  if (!body.ok) {
    return NextResponse.json({ error: body.message }, { status: body.status });
  }
  const candidate = saveVersionSchema.safeParse(body.value);
  if (!candidate.success) {
    return NextResponse.json(
      { error: "The proposed app version is invalid. Generate a new preview." },
      { status: 400 },
    );
  }

  const { projectId } = await context.params;
  const result = await withUserContext(user.id, async (transaction) => {
    await transaction.execute(
      sql`select pg_advisory_xact_lock(hashtext(${`app-version:${user.id}:${projectId}`}))`,
    );
    const [project] = await transaction
      .select({ id: projects.id })
      .from(projects)
      .where(eq(projects.id, projectId))
      .limit(1);
    if (!project) {
      return { kind: "missing" as const };
    }
    const [active] = await transaction
      .select({ version: appVersions.version, spec: appVersions.spec })
      .from(appVersions)
      .where(eq(appVersions.projectId, projectId))
      .orderBy(desc(appVersions.version))
      .limit(1);
    if (!active || active.version !== candidate.data.expectedVersion) {
      return { kind: "stale" as const };
    }
    const previous = AppSpecSchema.safeParse(active.spec);
    if (!previous.success) {
      throw new Error("The active app specification is invalid.");
    }
    const savedRecords = await transaction
      .select({ data: records.data })
      .from(records)
      .where(eq(records.projectId, projectId));
    const compatibility = checkAppSpecCompatibility(
      previous.data,
      candidate.data.spec,
      savedRecords.map((record) => record.data),
    );
    if (!compatibility.compatible) {
      return { kind: "incompatible" as const, problems: compatibility.problems };
    }
    const version = active.version + 1;
    await transaction.insert(appVersions).values({
      projectId,
      userId: user.id,
      version,
      spec: candidate.data.spec,
    });
    await transaction
      .update(projects)
      .set({ name: candidate.data.spec.title, updatedAt: new Date() })
      .where(and(eq(projects.id, projectId), eq(projects.userId, user.id)));
    return { kind: "saved" as const, version };
  });

  if (result.kind === "missing") {
    return NextResponse.json({ error: "Project not found." }, { status: 404 });
  }
  if (result.kind === "stale") {
    return NextResponse.json(
      { error: "This app changed after the preview. Generate a fresh preview." },
      { status: 409 },
    );
  }
  if (result.kind === "incompatible") {
    return NextResponse.json(
      { error: "This change is incompatible with saved data.", problems: result.problems },
      { status: 409 },
    );
  }
  return NextResponse.json({ version: result.version, spec: candidate.data.spec });
}
