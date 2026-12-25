import { and, eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-session";
import { withUserContext } from "@/lib/db";
import { documents, projects } from "@/lib/db/schema";
import { processDocument } from "@/lib/document-processing";
import { reportOperationalError } from "@/lib/operational";

type RouteContext = {
  params: Promise<{ projectId: string; documentId: string }>;
};

export async function POST(_request: Request, context: RouteContext) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in to retry document indexing." }, { status: 401 });
  }

  const { projectId, documentId } = await context.params;
  let retry;
  try {
    retry = await withUserContext(user.id, async (transaction) => {
      await transaction.execute(
        sql`select pg_advisory_xact_lock(hashtext(${`document-retry:${user.id}:${documentId}`}))`,
      );
      const [project] = await transaction
        .select({ id: projects.id })
        .from(projects)
        .where(eq(projects.id, projectId))
        .limit(1);
      if (!project) {
        return { kind: "missing" as const };
      }

      const [document] = await transaction
        .select({
          id: documents.id,
          filename: documents.filename,
          sourceText: documents.sourceText,
          status: documents.status,
        })
        .from(documents)
        .where(
          and(
            eq(documents.id, documentId),
            eq(documents.projectId, projectId),
            eq(documents.userId, user.id),
          ),
        )
        .limit(1);
      if (!document) {
        return { kind: "missing" as const };
      }
      if (document.status !== "failed") {
        return { kind: "not_failed" as const };
      }
      if (!document.sourceText) {
        return { kind: "source_missing" as const };
      }
      const sourceText = document.sourceText;

      await transaction
        .update(documents)
        .set({ status: "processing" })
        .where(eq(documents.id, documentId));
      return { kind: "ready" as const, ...document, sourceText };
    });
  } catch (error) {
    reportOperationalError("database", error);
    return NextResponse.json(
      { error: "The document could not be prepared for retry." },
      { status: 503 },
    );
  }

  if (retry.kind === "missing") {
    return NextResponse.json({ error: "Document not found." }, { status: 404 });
  }
  if (retry.kind === "not_failed") {
    return NextResponse.json(
      { error: "Only failed document indexing can be retried." },
      { status: 409 },
    );
  }
  if (retry.kind === "source_missing") {
    return NextResponse.json(
      { error: "The original text is unavailable. Remove this item and upload it again." },
      { status: 409 },
    );
  }

  const result = await processDocument({
    userId: user.id,
    projectId,
    documentId,
    filename: retry.filename,
    text: retry.sourceText,
  });
  if (!result.ok) {
    return NextResponse.json(
      {
        error: result.error,
        document: {
          id: documentId,
          filename: retry.filename,
          chunkCount: 0,
          status: "failed",
          canRetry: true,
        },
      },
      {
        status: result.status,
        ...(result.retryAfter
          ? { headers: { "Retry-After": result.retryAfter } }
          : {}),
      },
    );
  }
  return NextResponse.json({ document: result.document });
}
