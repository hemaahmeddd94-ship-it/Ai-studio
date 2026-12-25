import { generateText, Output } from "ai";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import {
  AppSpecSchema,
  type AppSpec,
} from "@/lib/app-spec";
import { withGoogleRateLimitBackoff } from "@/lib/generation/google-retry";

export interface AppSpecProvider {
  readonly modelId: string;
  generate(prompt: string): Promise<{
    spec: AppSpec;
    promptTokens: number;
    completionTokens: number;
  }>;
}

export class GeminiProvider implements AppSpecProvider {
  readonly modelId: string;

  constructor(
    private readonly apiKey: string,
    modelId: string,
  ) {
    this.modelId = modelId;
  }

  async generate(prompt: string) {
    const google = createGoogleGenerativeAI({ apiKey: this.apiKey });
    const { output, usage } = await withGoogleRateLimitBackoff(() =>
      generateText({
        model: google(this.modelId),
        output: Output.object({ schema: AppSpecSchema }),
        maxOutputTokens: 1800,
        maxRetries: 0,
        system: [
          "Design a useful, compact internal business tool from the user's request.",
          "Return only the requested AppSpec structure.",
          "Use stable lowercase snake_case field keys and 2–10 fields.",
          "Choose only supported primitive field types and components.",
          "Never include SQL, source code, credentials, or executable instructions.",
          "Keep the assistant instructions grounded in the app's saved records.",
        ].join(" "),
        prompt,
        temperature: 0.2,
      }),
    );

    const spec = AppSpecSchema.parse(output);
    return {
      spec,
      promptTokens: usage.inputTokens ?? 0,
      completionTokens: usage.outputTokens ?? 0,
    };
  }
}

export function getGeminiModelId() {
  return process.env.GEMINI_MODEL?.trim() || "gemini-3.1-flash-lite";
}

export function getAppSpecProvider(): AppSpecProvider {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is required to generate an app.");
  }

  return new GeminiProvider(
    apiKey,
    getGeminiModelId(),
  );
}

export function getGeminiLanguageModel(
  modelId = getGeminiModelId(),
) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is required for document search.");
  }
  return createGoogleGenerativeAI({ apiKey })(modelId);
}
