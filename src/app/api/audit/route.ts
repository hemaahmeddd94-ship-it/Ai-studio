import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-session";
import { withUserContext } from "@/lib/db";
import { auditEvents, projects } from "@/lib/db/schema";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in to view the audit log." }, { status: 401 });
  }

  const events = await withUserContext(user.id, async (transaction) =>
    transaction
      .select({
        id: auditEvents.id,
        projectName: projects.name,
        actionId: auditEvents.actionId,
        event: auditEvents.event,
        details: auditEvents.details,
        createdAt: auditEvents.createdAt,
      })
      .from(auditEvents)
      .innerJoin(projects, eq(projects.id, auditEvents.projectId))
      .orderBy(desc(auditEvents.createdAt))
      .limit(100),
  );

  return NextResponse.json({ events });
}
