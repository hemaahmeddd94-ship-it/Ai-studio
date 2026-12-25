import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-session";
import { withUserContext } from "@/lib/db";
import { documents, projects } from "@/lib/db/schema";

type RouteContext = {
  params: Promise<{ projectId: string; documentId: string }>;
};

export async function DELETE(_request: Request, context: RouteContext) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in to remove documents." }, { status: 401 });
  }

  const { projectId, documentId } = await context.params;
  const deleted = await withUserContext(user.id, async (transaction) => {
    const [project] = await transaction
      .select({ id: projects.id })
      .from(projects)
      .where(eq(projects.id, projectId))
      .limit(1);
    if (!project) {
      return false;
    }

    const rows = await transaction
      .delete(documents)
      .where(
        and(
          eq(documents.id, documentId),
          eq(documents.projectId, projectId),
          eq(documents.userId, user.id),
        ),
      )
      .returning({ id: documents.id });
    return rows.length > 0;
  });

  if (!deleted) {
    return NextResponse.json({ error: "Document not found." }, { status: 404 });
  }
  return new Response(null, { status: 204 });
}
