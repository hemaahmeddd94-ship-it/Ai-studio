import { eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth-session";
import { maximumDocumentCharacters, chunkDocument } from "@/lib/documents";
import { withUserContext } from "@/lib/db";
import {
  documents,
  projects,
} from "@/lib/db/schema";
import { processDocument } from "@/lib/document-processing";
import { reportOperationalError } from "@/lib/operational";
import { readJsonBody } from "@/lib/read-json";

const documentRequestSchema = z
  .object({
    filename: z.string().trim().min(1).max(100),
    text: z.string().min(1).max(maximumDocumentCharacters),
  })
  .strict();

type RouteContext = { params: Promise<{ projectId: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in to view documents." }, { status: 401 });
  }

  const { projectId } = await context.params;
  const result = await withUserContext(user.id, async (transaction) => {
    const [project] = await transaction
      .select({ id: projects.id })
      .from(projects)
      .where(eq(projects.id, projectId))
      .limit(1);
    if (!project) {
      return null;
    }

    return transaction
      .select({
        id: documents.id,
        filename: documents.filename,
        chunkCount: documents.chunkCount,
        status: documents.status,
        createdAt: documents.createdAt,
        canRetry: sql<boolean>`${documents.sourceText} is not null`,
      })
      .from(documents)
      .where(eq(documents.projectId, projectId));
  });

  if (!result) {
    return NextResponse.json({ error: "Project not found." }, { status: 404 });
  }
  return NextResponse.json({ documents: result });
}

export async function POST(request: Request, context: RouteContext) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in to add documents." }, { status: 401 });
  }

  const { projectId } = await context.params;
  const body = await readJsonBody(request, 64_000);
  if (!body.ok) {
    return NextResponse.json({ error: body.message }, { status: body.status });
  }
  const parsed = documentRequestSchema.safeParse(body.value);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          "Upload a .txt or .md document with at most 50,000 characters.",
      },
      { status: 400 },
    );
  }

  const filename = parsed.data.filename.replace(/[\u0000-\u001f\u007f]/g, "");
  if (!/\.(txt|md)$/i.test(filename)) {
    return NextResponse.json(
      { error: "Only plain-text (.txt) and Markdown (.md) files are supported." },
      { status: 415 },
    );
  }

  try {
    chunkDocument(parsed.data.text);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Document is invalid." },
      { status: 400 },
    );
  }

  let document;
  try {
    document = await withUserContext(user.id, async (transaction) => {
      await transaction.execute(
        sql`select pg_advisory_xact_lock(hashtext(${`documents:${user.id}:${projectId}`}))`,
      );

      const [project] = await transaction
        .select({ id: projects.id })
        .from(projects)
        .where(eq(projects.id, projectId))
        .limit(1);
      if (!project) {
        return { kind: "missing" as const };
      }

      const [usage] = await transaction
        .select({ count: sql<number>`count(*)::int` })
        .from(documents)
        .where(eq(documents.projectId, projectId));
      if ((usage?.count ?? 0) >= 6) {
        return { kind: "limit" as const };
      }

      const [created] = await transaction
        .insert(documents)
        .values({
          projectId,
          userId: user.id,
          filename,
          sourceText: parsed.data.text,
          chunkCount: 0,
          status: "processing",
        })
        .returning({ id: documents.id });
      if (!created) {
        throw new Error("Could not reserve this document.");
      }
      return { kind: "created" as const, id: created.id };
    });
  } catch (error) {
    reportOperationalError("database", error);
    return NextResponse.json(
      { error: "Document storage is temporarily unavailable." },
      { status: 503 },
    );
  }

  if (document.kind === "missing") {
    return NextResponse.json({ error: "Project not found." }, { status: 404 });
  }
  if (document.kind === "limit") {
    return NextResponse.json(
      { error: "Each app can store up to six documents." },
      { status: 429 },
    );
  }

  const result = await processDocument({
    userId: user.id,
    projectId,
    documentId: document.id,
    filename,
    text: parsed.data.text,
  });
  if (!result.ok) {
    return NextResponse.json(
      {
        error: result.error,
        document: {
          id: document.id,
          filename,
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
  return NextResponse.json({ document: result.document }, { status: 201 });
}
