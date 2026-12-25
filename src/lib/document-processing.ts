import { eq } from "drizzle-orm";
import { withUserContext } from "@/lib/db";
import { documentChunks, documents } from "@/lib/db/schema";
import { embedTexts, embeddingModelId } from "@/lib/generation/embeddings";
import { GoogleRateLimitError } from "@/lib/generation/google-retry";
import {
  reportGeminiProviderError,
  reportOperationalError,
} from "@/lib/operational";
import { chunkDocument } from "@/lib/documents";
import { reserveGeneration, settleGeneration } from "@/lib/usage";

type ProcessDocumentInput = {
  userId: string;
  projectId: string;
  documentId: string;
  filename: string;
  text: string;
};

export async function processDocument(input: ProcessDocumentInput) {
  const chunks = chunkDocument(input.text);
  let reservation;
  try {
    reservation = await reserveGeneration(
      input.userId,
      embeddingModelId,
      { maximumPromptTokens: 50_000, maximumOutputTokens: 0 },
    );
  } catch (error) {
    reportOperationalError("database", error);
    await markDocumentFailed(input.userId, input.documentId);
    return {
      ok: false as const,
      status: 503,
      error: "Usage limits are temporarily unavailable.",
    };
  }

  if (!reservation.ok) {
    if (reservation.reason === "global_budget") {
      reportOperationalError("ai_budget");
    }
    await markDocumentFailed(input.userId, input.documentId);
    return {
      ok: false as const,
      status: 429,
      error:
        reservation.reason === "user_quota"
          ? "You have reached this month's 30 AI requests."
          : reservation.reason === "failed_attempt_limit"
            ? "Too many unsuccessful or in-progress AI requests this month. Please wait before trying again."
            : "AI Studio has reached its daily generation budget.",
    };
  }

  let persistingEmbeddings = false;
  try {
    const { embeddings, usage } = await embedTexts(
      chunks.map((chunk) => chunk.content),
    );
    if (embeddings.length !== chunks.length) {
      throw new Error("The embedding provider returned an incomplete result.");
    }

    persistingEmbeddings = true;
    await settleGeneration({
      userId: input.userId,
      eventId: reservation.eventId,
      day: reservation.day,
      reservedCostUsd: reservation.reservedCostUsd,
      status: "completed",
      promptTokens: usage.tokens,
      onCompleted: async (transaction) => {
        await transaction
          .delete(documentChunks)
          .where(eq(documentChunks.documentId, input.documentId));
        await transaction.insert(documentChunks).values(
          chunks.map((chunk, index) => ({
            documentId: input.documentId,
            projectId: input.projectId,
            userId: input.userId,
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
          .set({ chunkCount: chunks.length, status: "ready", sourceText: null })
          .where(eq(documents.id, input.documentId));
      },
    });

    return {
      ok: true as const,
      document: {
        id: input.documentId,
        filename: input.filename,
        chunkCount: chunks.length,
        status: "ready" as const,
        canRetry: false,
      },
    };
  } catch (error) {
    const rateLimited = error instanceof GoogleRateLimitError;
    if (persistingEmbeddings) {
      reportOperationalError(
        rateLimited ? "gemini_rate_limit" : "application",
        error,
        { operation: "document_persistence" },
      );
    } else {
      reportGeminiProviderError(
        rateLimited ? "gemini_rate_limit" : "application",
        error,
      );
    }
    try {
      await settleGeneration({
        userId: input.userId,
        eventId: reservation.eventId,
        day: reservation.day,
        reservedCostUsd: reservation.reservedCostUsd,
        status: "failed",
        releaseReservation: rateLimited,
      });
    } catch (settlementError) {
      reportOperationalError("database", settlementError);
    }
    try {
      await markDocumentFailed(input.userId, input.documentId);
    } catch (markError) {
      reportOperationalError("database", markError);
    }
    return {
      ok: false as const,
      status: rateLimited ? 429 : 502,
      error: rateLimited
        ? "Gemini is temporarily rate-limited. Please wait a minute and try again."
        : "The document could not be indexed. Retry or remove it.",
      ...(rateLimited ? { retryAfter: "60" } : {}),
    };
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
