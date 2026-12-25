import {
  createGoogleGenerativeAI,
  type GoogleEmbeddingModelOptions,
} from "@ai-sdk/google";
import { embedMany } from "ai";
import { withGoogleRateLimitBackoff } from "@/lib/generation/google-retry";

export const embeddingModelId = "gemini-embedding-001";
export const embeddingDimensions = 1536;

function getGeminiEmbeddingModel() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is required for document search.");
  }
  return createGoogleGenerativeAI({ apiKey }).embedding(embeddingModelId);
}

export async function embedTexts(values: string[]) {
  return withGoogleRateLimitBackoff(() =>
    embedMany({
      model: getGeminiEmbeddingModel(),
      values,
      maxParallelCalls: 1,
      maxRetries: 0,
      providerOptions: {
        google: {
          outputDimensionality: embeddingDimensions,
          taskType: "RETRIEVAL_DOCUMENT",
        } satisfies GoogleEmbeddingModelOptions,
      },
    }),
  );
}

export async function embedQuestion(value: string) {
  const result = await withGoogleRateLimitBackoff(() =>
    embedMany({
      model: getGeminiEmbeddingModel(),
      values: [value],
      maxRetries: 0,
      providerOptions: {
        google: {
          outputDimensionality: embeddingDimensions,
          taskType: "RETRIEVAL_QUERY",
        } satisfies GoogleEmbeddingModelOptions,
      },
    }),
  );
  const embedding = result.embeddings[0];
  if (!embedding) {
    throw new Error("The embedding provider returned no vector.");
  }
  return { embedding, tokens: result.usage.tokens };
}
