import { eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth-session";
import {
  chunkDocument,
  maximumDocumentCharacters,
} from "@/lib/documents";
import {
  embedTexts,
  embeddingModelId,
} from "@/lib/generation/embeddings";
import { GoogleRateLimitError } from "@/lib/generation/google-retry";
import { withUserContext } from "@/lib/db";
import { reserveGeneration, settleGeneration } from "@/lib/usage";
import {
  documentChunks,
  documents,
  projects,
} from "@/lib/db/schema";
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

  let chunks;
  try {
    chunks = chunkDocument(parsed.data.text);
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
    console.error("Could not reserve document ingestion.", error);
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

  let reservation;
  try {
    reservation = await reserveGeneration(
      user.id,
      embeddingModelId,
      { maximumPromptTokens: 50_000, maximumOutputTokens: 0 },
    );
  } catch (error) {
    console.error("Could not reserve document-indexing quota.", error);
    await markDocumentFailed(user.id, document.id);
    return NextResponse.json(
      { error: "Usage limits are temporarily unavailable." },
      { status: 503 },
    );
  }
  if (!reservation.ok) {
    await markDocumentFailed(user.id, document.id);
    return NextResponse.json(
      {
        error:
          reservation.reason === "user_quota"
            ? "You have reached this month's 30 AI requests."
            : reservation.reason === "failed_attempt_limit"
              ? "Too many unsuccessful or in-progress AI requests this month. Please wait before trying again."
              : "AI Studio has reached its daily generation budget.",
      },
      { status: 429 },
    );
  }

  try {
    const { embeddings, usage } = await embedTexts(
      chunks.map((chunk) => chunk.content),
    );
    if (embeddings.length !== chunks.length) {
      throw new Error("The embedding provider returned an incomplete result.");
    }

    await settleGeneration({
      userId: user.id,
      eventId: reservation.eventId,
      day: reservation.day,
      reservedCostUsd: reservation.reservedCostUsd,
      status: "completed",
      promptTokens: usage.tokens,
      onCompleted: async (transaction) => {
        await transaction.insert(documentChunks).values(
          chunks.map((chunk, index) => ({
            documentId: document.id,
            projectId,
            userId: user.id,
            chunkIndex: chunk.index,
            content: chunk.content,
            sourceStart: chunk.start,
            sourceEnd: chunk.end,
            embeddingModel: embeddingModelId,
            embedding: embeddings[index]!,
          })),
        );
        await transaction
          .update(documents)
          .set({ chunkCount: chunks.length, status: "ready" })
          .where(eq(documents.id, document.id));
      },
    });

    return NextResponse.json(
      {
        document: {
          id: document.id,
          filename,
          chunkCount: chunks.length,
          status: "ready",
        },
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("Document embedding or storage failed.", error);
    const rateLimited = error instanceof GoogleRateLimitError;
    try {
      await settleGeneration({
        userId: user.id,
        eventId: reservation.eventId,
        day: reservation.day,
        reservedCostUsd: reservation.reservedCostUsd,
        status: "failed",
        releaseReservation: rateLimited,
      });
      await markDocumentFailed(user.id, document.id);
    } catch (settlementError) {
      console.error("Failed to settle document-indexing reservation.", settlementError);
    }
    return NextResponse.json(
      {
        error: rateLimited
          ? "Gemini is temporarily rate-limited. Please wait a minute and try again."
          : "The document could not be indexed. Remove it and try again.",
      },
      {
        status: rateLimited ? 429 : 502,
        ...(rateLimited ? { headers: { "Retry-After": "60" } } : {}),
      },
    );
  }
}

async function markDocumentFailed(userId: string, documentId: string) {
  await withUserContext(userId, async (transaction) => {
    await transaction
      .update(documents)
      .set({ status: "failed" })
      .where(eq(documents.id, documentId));
  });
}
