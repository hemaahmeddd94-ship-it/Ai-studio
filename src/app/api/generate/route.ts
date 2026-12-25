import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-session";
import { GenerationRequestSchema } from "@/lib/app-spec";
import { appVersions, projects } from "@/lib/db/schema";
import { getAppSpecProvider } from "@/lib/generation/provider";
import { readJsonBody } from "@/lib/read-json";
import { reserveGeneration, settleGeneration } from "@/lib/usage";

export const maxDuration = 30;

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Create an account or sign in to generate and save an app." },
      { status: 401 },
    );
  }

  const body = await readJsonBody(request, 16_384);
  if (!body.ok) {
    return NextResponse.json(
      { error: body.message },
      { status: body.status },
    );
  }

  const parsed = GenerationRequestSchema.safeParse(body.value);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          "Enter a request between 12 and 1,200 characters to generate an app.",
      },
      { status: 400 },
    );
  }

  let provider;
  try {
    provider = getAppSpecProvider();
  } catch (error) {
    console.error("App generation is not configured.", error);
    return NextResponse.json(
      { error: "App generation is not configured. Add an OpenAI API key." },
      { status: 503 },
    );
  }

  let reservation;
  try {
    reservation = await reserveGeneration(user.id, provider.modelId);
  } catch (error) {
    console.error("Failed to reserve generation quota.", error);
    return NextResponse.json(
      { error: "Usage limits are temporarily unavailable." },
      { status: 503 },
    );
  }

  if (!reservation.ok) {
    const isUserLimit = reservation.reason === "user_quota";
    return NextResponse.json(
      {
        error: isUserLimit
          ? "You have reached this month's 30 app generations."
          : "AI Studio has reached its daily generation budget. Try again tomorrow.",
      },
      { status: 429 },
    );
  }

  try {
    const generated = await provider.generate(parsed.data.prompt);
    const project = await settleGeneration({
      userId: user.id,
      eventId: reservation.eventId,
      day: reservation.day,
      reservedCostUsd: reservation.reservedCostUsd,
      status: "completed",
      promptTokens: generated.promptTokens,
      completionTokens: generated.completionTokens,
      onCompleted: async (transaction) => {
        const [createdProject] = await transaction
          .insert(projects)
          .values({ userId: user.id, name: generated.spec.title })
          .returning({ id: projects.id, name: projects.name });

        if (!createdProject) {
          throw new Error("Failed to create the generated project.");
        }

        await transaction.insert(appVersions).values({
          projectId: createdProject.id,
          userId: user.id,
          version: 1,
          spec: generated.spec,
        });

        return createdProject;
      },
    });

    return NextResponse.json({
      project: {
        ...project,
        version: 1,
        spec: generated.spec,
      },
    });
  } catch (error) {
    console.error("App generation failed.", error);
    try {
      await settleGeneration({
        userId: user.id,
        eventId: reservation.eventId,
        day: reservation.day,
        reservedCostUsd: reservation.reservedCostUsd,
        status: "failed",
      });
    } catch (settlementError) {
      console.error("Failed to settle generation reservation.", settlementError);
    }

    return NextResponse.json(
      { error: "The app could not be generated. Your saved projects are unchanged." },
      { status: 502 },
    );
  }
}
