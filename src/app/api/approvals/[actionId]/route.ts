import { and, eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth-session";
import { AppSpecSchema, createRecordSchema } from "@/lib/app-spec";
import { withUserContext } from "@/lib/db";
import {
  agentActions,
  appVersions,
  auditEvents,
  projects,
  records,
} from "@/lib/db/schema";
import { readJsonBody } from "@/lib/read-json";

const resolutionSchema = z
  .object({ decision: z.enum(["approve", "reject"]) })
  .strict();

export async function POST(
  request: Request,
  context: { params: Promise<{ actionId: string }> },
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in to review actions." }, { status: 401 });
  }

  const body = await readJsonBody(request, 2_048);
  if (!body.ok) {
    return NextResponse.json({ error: body.message }, { status: body.status });
  }
  const parsed = resolutionSchema.safeParse(body.value);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Choose approve or reject." },
      { status: 400 },
    );
  }
  const { actionId } = await context.params;

  const result = await withUserContext(user.id, async (transaction) => {
    await transaction.execute(
      sql`select pg_advisory_xact_lock(hashtext(${`approval:${user.id}:${actionId}`}))`,
    );

    const [action] = await transaction
      .select()
      .from(agentActions)
      .where(eq(agentActions.id, actionId))
      .limit(1);
    if (!action) {
      return { kind: "missing" as const };
    }
    if (action.status !== "pending") {
      return { kind: "resolved" as const };
    }

    const [project] = await transaction
      .select({ id: projects.id })
      .from(projects)
      .where(eq(projects.id, action.projectId))
      .limit(1);
    if (!project) {
      return { kind: "missing" as const };
    }

    let recordId: string | undefined;
    if (parsed.data.decision === "approve") {
      if (action.kind !== "create_record") {
        throw new Error("This action type is not supported.");
      }

      const [version] = await transaction
        .select({ spec: appVersions.spec })
        .from(appVersions)
        .where(eq(appVersions.projectId, action.projectId))
        .limit(1);
      const spec = AppSpecSchema.safeParse(version?.spec);
      if (!spec.success) {
        throw new Error("Saved app specification is invalid.");
      }
      const payload = createRecordSchema(spec.data).safeParse(action.payload);
      if (!payload.success) {
        return { kind: "invalid" as const };
      }
      const [savedRecord] = await transaction
        .insert(records)
        .values({
          projectId: action.projectId,
          userId: user.id,
          data: payload.data,
        })
        .returning({ id: records.id });
      if (!savedRecord) {
        throw new Error("Approved record could not be saved.");
      }
      recordId = savedRecord.id;
    }

    const status =
      parsed.data.decision === "approve" ? "executed" : "rejected";
    await transaction
      .update(agentActions)
      .set({ status, resolvedAt: new Date() })
      .where(
        and(
          eq(agentActions.id, action.id),
          eq(agentActions.status, "pending"),
        ),
      );

    await transaction.insert(auditEvents).values({
      projectId: action.projectId,
      userId: user.id,
      actionId: action.id,
      event:
        parsed.data.decision === "approve"
          ? "action_approved"
          : "action_rejected",
      details: recordId ? { recordId } : { kind: action.kind },
    });
    return { kind: "resolved" as const, status, recordId };
  });

  if (result.kind === "missing") {
    return NextResponse.json({ error: "Action not found." }, { status: 404 });
  }
  if (result.kind === "invalid") {
    return NextResponse.json(
      { error: "This action no longer matches the app's current fields." },
      { status: 409 },
    );
  }
  if (result.kind === "resolved") {
    return NextResponse.json({
      status: result.status ?? "already_resolved",
      recordId: result.recordId,
    });
  }
  return NextResponse.json({ status: "already_resolved" });
}
