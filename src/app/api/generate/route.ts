import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-session";
import { AppSpecSchema, GenerationRequestSchema } from "@/lib/app-spec";
import { appVersions, projects } from "@/lib/db/schema";
import { getAppSpecProvider } from "@/lib/generation/provider";
import { GoogleRateLimitError } from "@/lib/generation/google-retry";
import { readJsonBody } from "@/lib/read-json";
import { reportOperationalError } from "@/lib/operational";
import { reserveGeneration, settleGeneration } from "@/lib/usage";

export const maxDuration = 30;

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Create an account or sign in to generate and save an app." },
      { status: 401 },
    );
  }

  const body = await readJsonBody(request, 16_384);
  if (!body.ok) {
    return NextResponse.json(
      { error: body.message },
      { status: body.status },
    );
  }

  const parsed = GenerationRequestSchema.safeParse(body.value);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          "Enter a request between 12 and 1,200 characters to generate an app.",
      },
      { status: 400 },
    );
  }

  let provider;
  try {
    provider = getAppSpecProvider();
  } catch (error) {
    reportOperationalError("application", error);
    return NextResponse.json(
      { error: "App generation is not configured. Add a Gemini API key." },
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
    const message =
      reservation.reason === "user_quota"
        ? "You have reached this month's 30 app generations."
        : reservation.reason === "failed_attempt_limit"
          ? "Too many unsuccessful or in-progress AI requests this month. Please wait before trying again."
          : "AI Studio has reached its daily generation budget. Try again tomorrow.";
    return NextResponse.json(
      { error: message },
      { status: 429 },
    );
  }

  try {
    const generated = await provider.generate(parsed.data.prompt);
    const spec = AppSpecSchema.safeParse(generated.spec);
    if (!spec.success) {
      throw new Error("The Gemini provider returned an invalid app specification.");
    }
    const project = await settleGeneration({
      userId: user.id,
      eventId: reservation.eventId,
      day: reservation.day,
      reservedCostUsd: reservation.reservedCostUsd,
      status: "completed",
      promptTokens: generated.promptTokens,
      completionTokens: generated.completionTokens,
      onCompleted: async (transaction) => {
        const [createdProject] = await transaction
          .insert(projects)
          .values({ userId: user.id, name: spec.data.title })
          .returning({ id: projects.id, name: projects.name });

        if (!createdProject) {
          throw new Error("Failed to create the generated project.");
        }

        await transaction.insert(appVersions).values({
          projectId: createdProject.id,
          userId: user.id,
          version: 1,
          spec: spec.data,
        });

        return createdProject;
      },
    });

    return NextResponse.json({
      project: {
        ...project,
        version: 1,
        spec: spec.data,
      },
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
          : "The app could not be generated. Your saved projects are unchanged.",
      },
      {
        status: rateLimited ? 429 : 502,
        ...(rateLimited ? { headers: { "Retry-After": "60" } } : {}),
      },
    );
  }
}
