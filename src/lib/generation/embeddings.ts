import {
  createGoogleGenerativeAI,
  type GoogleEmbeddingModelOptions,
} from "@ai-sdk/google";
import { embedMany } from "ai";
import { withGoogleRateLimitBackoff } from "@/lib/generation/google-retry";

export const embeddingModelId = "gemini-embedding-001";
export const embeddingDimensions = 1536;

function getTokenCount(reportedTokens: number, values: string[]) {
  if (Number.isSafeInteger(reportedTokens) && reportedTokens >= 0) {
    return reportedTokens;
  }

  // Gemini embedding responses omit usage metadata.
  return values.reduce((total, value) => total + Math.ceil(value.length / 4), 0);
}

function getGeminiEmbeddingModel() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is required for document search.");
  }
  return createGoogleGenerativeAI({ apiKey }).embedding(embeddingModelId);
}

export async function embedTexts(values: string[]) {
  const result = await withGoogleRateLimitBackoff(() =>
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
  return {
    ...result,
    usage: {
      ...result.usage,
      tokens: getTokenCount(result.usage.tokens, values),
    },
  };
}

export async function embedQuestion(value: string) {
  const values = [value];
  const result = await withGoogleRateLimitBackoff(() =>
    embedMany({
      model: getGeminiEmbeddingModel(),
      values,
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
  return {
    embedding,
    tokens: getTokenCount(result.usage.tokens, values),
  };
}
