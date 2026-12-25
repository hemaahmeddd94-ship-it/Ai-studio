import { createOpenAI } from "@ai-sdk/openai";
import { embedMany } from "ai";

export const embeddingModelId = "text-embedding-3-small";
export const embeddingDimensions = 1536;

function getOpenAIEmbeddingModel() {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY is required for document search.");
  }
  return createOpenAI({ apiKey }).embedding(embeddingModelId);
}

export async function embedTexts(values: string[]) {
  return embedMany({
    model: getOpenAIEmbeddingModel(),
    values,
    maxParallelCalls: 2,
    maxRetries: 1,
  });
}

export async function embedQuestion(value: string) {
  const result = await embedMany({
    model: getOpenAIEmbeddingModel(),
    values: [value],
    maxRetries: 1,
  });
  const embedding = result.embeddings[0];
  if (!embedding) {
    throw new Error("The embedding provider returned no vector.");
  }
  return { embedding, tokens: result.usage.tokens };
}
