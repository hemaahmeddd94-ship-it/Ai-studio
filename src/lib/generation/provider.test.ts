import { describe, expect, it, vi } from "vitest";
import { demoAppSpec } from "@/lib/app-spec";

const { generateTextMock } = vi.hoisted(() => ({
  generateTextMock: vi.fn(),
}));

vi.mock("ai", async (importOriginal) => ({
  ...(await importOriginal<typeof import("ai")>()),
  generateText: generateTextMock,
}));

vi.mock("@ai-sdk/google", () => ({
  createGoogleGenerativeAI: vi.fn(() => (modelId: string) => ({ modelId })),
}));

import {
  GeminiProvider,
  getAppSpecProvider,
} from "@/lib/generation/provider";

describe("Gemini AppSpec provider", () => {
  it("uses Gemini and returns a validated structured AppSpec", async () => {
    generateTextMock.mockResolvedValue({
      output: demoAppSpec,
      usage: { inputTokens: 53, outputTokens: 78 },
    });
    const provider = new GeminiProvider("test-key", "gemini-3.1-flash-lite");

    await expect(provider.generate("Create a customer renewal tracker")).resolves.toEqual({
      spec: demoAppSpec,
      promptTokens: 53,
      completionTokens: 78,
    });
    expect(generateTextMock).toHaveBeenCalledWith(
      expect.objectContaining({
        model: { modelId: "gemini-3.1-flash-lite" },
        maxRetries: 0,
      }),
    );
  });

  it("rejects a provider result that does not match the AppSpec schema", async () => {
    generateTextMock.mockResolvedValue({
      output: { ...demoAppSpec, sql: "select * from users" },
      usage: { inputTokens: 1, outputTokens: 1 },
    });

    await expect(
      new GeminiProvider("test-key", "gemini-3.1-flash-lite").generate("Build an internal tool"),
    ).rejects.toThrow();
  });

  it("uses a bounded refinement prompt and returns a validated candidate", async () => {
    generateTextMock.mockResolvedValue({
      output: demoAppSpec,
      usage: { inputTokens: 63, outputTokens: 81 },
    });
    const provider = new GeminiProvider("test-key", "gemini-3.1-flash-lite");

    await expect(
      provider.refine(demoAppSpec, "Add a notes field to each renewal"),
    ).resolves.toEqual({
      spec: demoAppSpec,
      promptTokens: 63,
      completionTokens: 81,
    });
    expect(generateTextMock).toHaveBeenCalledWith(
      expect.objectContaining({
        maxRetries: 0,
        prompt: expect.stringContaining("Current AppSpec:"),
      }),
    );
  });

  it("defaults to the requested model and reads GEMINI_API_KEY", () => {
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    vi.stubEnv("GEMINI_MODEL", "");
    expect(getAppSpecProvider()).toMatchObject({
      modelId: "gemini-3.1-flash-lite",
    });
    vi.unstubAllEnvs();
  });
});
