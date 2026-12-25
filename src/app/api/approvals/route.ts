import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-session";
import { withUserContext } from "@/lib/db";
import { agentActions, projects } from "@/lib/db/schema";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in to review actions." }, { status: 401 });
  }

  const actions = await withUserContext(user.id, async (transaction) =>
    transaction
      .select({
        id: agentActions.id,
        projectId: agentActions.projectId,
        projectName: projects.name,
        kind: agentActions.kind,
        payload: agentActions.payload,
        status: agentActions.status,
        createdAt: agentActions.createdAt,
      })
      .from(agentActions)
      .innerJoin(projects, eq(projects.id, agentActions.projectId))
      .where(eq(agentActions.status, "pending"))
      .orderBy(desc(agentActions.createdAt))
      .limit(50),
  );

  return NextResponse.json({ actions });
}
