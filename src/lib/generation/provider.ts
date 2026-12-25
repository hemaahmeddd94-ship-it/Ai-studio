import { generateText, Output } from "ai";
import { createOpenAI } from "@ai-sdk/openai";
import {
  AppSpecSchema,
  type AppSpec,
} from "@/lib/app-spec";

export interface AppSpecProvider {
  readonly modelId: string;
  generate(prompt: string): Promise<{
    spec: AppSpec;
    promptTokens: number;
    completionTokens: number;
  }>;
}

export class OpenAIAppSpecProvider implements AppSpecProvider {
  readonly modelId: string;

  constructor(
    private readonly apiKey: string,
    modelId: string,
  ) {
    this.modelId = modelId;
  }

  async generate(prompt: string) {
    const openai = createOpenAI({ apiKey: this.apiKey });
    const { output, usage } = await generateText({
      model: openai(this.modelId),
      output: Output.object({ schema: AppSpecSchema }),
      maxOutputTokens: 1800,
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
    });

    const spec = AppSpecSchema.parse(output);
    return {
      spec,
      promptTokens: usage.inputTokens ?? 0,
      completionTokens: usage.outputTokens ?? 0,
    };
  }
}

export function getAppSpecProvider(): AppSpecProvider {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY is required to generate an app.");
  }

  return new OpenAIAppSpecProvider(
    apiKey,
    process.env.OPENAI_MODEL ?? "gpt-4.1-mini",
  );
}
