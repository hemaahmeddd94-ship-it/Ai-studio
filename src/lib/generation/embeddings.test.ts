import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  embeddingDimensions,
  embeddingModelId,
  embedQuestion,
  embedTexts,
} from "@/lib/generation/embeddings";

const { embedManyMock, embeddingModelMock } = vi.hoisted(() => ({
  embedManyMock: vi.fn(),
  embeddingModelMock: vi.fn(),
}));

vi.mock("ai", async (importOriginal) => ({
  ...(await importOriginal<typeof import("ai")>()),
  embedMany: embedManyMock,
}));

vi.mock("@ai-sdk/google", () => ({
  createGoogleGenerativeAI: vi.fn(() =>
    Object.assign(vi.fn(), { embedding: embeddingModelMock }),
  ),
}));

describe("Gemini document embeddings", () => {
  beforeEach(() => {
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    embedManyMock.mockResolvedValue({
      embeddings: [[0.25, 0.75]],
      usage: { tokens: 12 },
    });
  });

  it("requests 1536-dimensional retrieval-document vectors", async () => {
    await embedTexts(["document passage"]);

    expect(embeddingModelMock).toHaveBeenCalledWith("gemini-embedding-001");
    expect(embedManyMock).toHaveBeenCalledWith(
      expect.objectContaining({
        maxRetries: 0,
        providerOptions: {
          google: {
            outputDimensionality: 1536,
            taskType: "RETRIEVAL_DOCUMENT",
          },
        },
      }),
    );
    expect(embeddingModelId).toBe("gemini-embedding-001");
    expect(embeddingDimensions).toBe(1536);
  });

  it("marks single question embeddings for retrieval queries", async () => {
    await expect(embedQuestion("What is the renewal date?")).resolves.toEqual({
      embedding: [0.25, 0.75],
      tokens: 12,
    });
    expect(embedManyMock).toHaveBeenCalledWith(
      expect.objectContaining({
        providerOptions: {
          google: {
            outputDimensionality: 1536,
            taskType: "RETRIEVAL_QUERY",
          },
        },
      }),
    );
  });

  it("estimates token usage when Gemini omits embedding usage metadata", async () => {
    embedManyMock.mockResolvedValue({
      embeddings: [[0.25, 0.75]],
      usage: { tokens: Number.NaN },
    });

    await expect(embedTexts(["12345678"])).resolves.toMatchObject({
      usage: { tokens: 2 },
    });
    await expect(embedQuestion("12345678")).resolves.toMatchObject({
      tokens: 2,
    });
  });
});
