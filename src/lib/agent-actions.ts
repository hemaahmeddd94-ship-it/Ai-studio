import { and, desc, eq, sql } from "drizzle-orm";
import { AppSpecSchema, createRecordSchema } from "@/lib/app-spec";
import { withUserContext } from "@/lib/db";
import {
  agentActions,
  appVersions,
  auditEvents,
  projects,
} from "@/lib/db/schema";

export async function proposeRecordAction(
  userId: string,
  projectId: string,
  untrustedData: unknown,
) {
  return withUserContext(userId, async (transaction) => {
    const [project] = await transaction
      .select({ id: projects.id })
      .from(projects)
      .where(eq(projects.id, projectId))
      .limit(1);
    if (!project) {
      return { kind: "missing" as const };
    }

    const [version] = await transaction
      .select({ spec: appVersions.spec })
      .from(appVersions)
      .where(eq(appVersions.projectId, projectId))
      .orderBy(desc(appVersions.version))
      .limit(1);
    const parsedSpec = AppSpecSchema.safeParse(version?.spec);
    if (!parsedSpec.success) {
      throw new Error("Saved app specification is invalid.");
    }

    const parsedData = createRecordSchema(parsedSpec.data).safeParse(
      untrustedData,
    );
    if (!parsedData.success) {
      return { kind: "invalid" as const };
    }

    await transaction.execute(
      sql`select pg_advisory_xact_lock(hashtext(${`agent-actions:${userId}:${projectId}`}))`,
    );
    const [pendingCount] = await transaction
      .select({ count: sql<number>`count(*)::int` })
      .from(agentActions)
      .where(
        and(
          eq(agentActions.projectId, projectId),
          eq(agentActions.status, "pending"),
        ),
      );
    if ((pendingCount?.count ?? 0) >= 20) {
      return { kind: "limit" as const };
    }

    const [action] = await transaction
      .insert(agentActions)
      .values({
        projectId,
        userId,
        kind: "create_record",
        payload: parsedData.data,
      })
      .returning({
        id: agentActions.id,
        createdAt: agentActions.createdAt,
      });
    if (!action) {
      throw new Error("Could not create a pending approval.");
    }

    await transaction.insert(auditEvents).values({
      projectId,
      userId,
      actionId: action.id,
      event: "action_proposed",
      details: { kind: "create_record" },
    });

    return { kind: "created" as const, action };
  });
}
