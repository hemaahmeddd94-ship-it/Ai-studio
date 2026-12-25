import { and, eq, gte, ne, sql } from "drizzle-orm";
import { dailyBudgets, usageEvents } from "@/lib/db/schema";
import { withUserContext } from "@/lib/db";
import type { Transaction } from "@/lib/db";

const monthlyUserLimit = 30;
const maximumPromptTokens = 10_000;
const maximumOutputTokens = 1_800;

function readPositiveNumber(name: string, defaultValue: number) {
  const value = process.env[name];
  if (value === undefined) {
    return defaultValue;
  }

  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error(`${name} must be a positive number.`);
  }
  return parsed;
}

function estimateCost(promptTokens: number, completionTokens: number) {
  const inputRate = readPositiveNumber("AI_INPUT_COST_PER_MILLION", 10);
  const outputRate = readPositiveNumber("AI_OUTPUT_COST_PER_MILLION", 30);
  return (
    (promptTokens * inputRate + completionTokens * outputRate) / 1_000_000
  ).toFixed(6);
}

export async function reserveGeneration(
  userId: string,
  model: string,
  limits: {
    maximumPromptTokens?: number;
    maximumOutputTokens?: number;
  } = {},
) {
  const reservation = estimateCost(
    limits.maximumPromptTokens ?? maximumPromptTokens,
    limits.maximumOutputTokens ?? maximumOutputTokens,
  );
  const globalDailyBudget = readPositiveNumber(
    "AI_GLOBAL_DAILY_BUDGET_USD",
    5,
  );
  const now = new Date();
  const day = now.toISOString().slice(0, 10);
  const monthStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1),
  );

  return withUserContext(userId, async (transaction) => {
    await transaction.execute(
      sql`select pg_advisory_xact_lock(hashtext('ai_studio_global_budget'))`,
    );

    const [usage] = await transaction
      .select({ count: sql<number>`count(*)::int` })
      .from(usageEvents)
      .where(
        and(
          eq(usageEvents.userId, userId),
          gte(usageEvents.createdAt, monthStart),
          ne(usageEvents.status, "failed"),
        ),
      );

    if ((usage?.count ?? 0) >= monthlyUserLimit) {
      return { ok: false as const, reason: "user_quota" as const };
    }

    const [budget] = await transaction
      .select({ reservedCostUsd: dailyBudgets.reservedCostUsd })
      .from(dailyBudgets)
      .where(eq(dailyBudgets.day, day))
      .limit(1);

    if (
      Number(budget?.reservedCostUsd ?? 0) + Number(reservation) >
      globalDailyBudget
    ) {
      return { ok: false as const, reason: "global_budget" as const };
    }

    await transaction
      .insert(dailyBudgets)
      .values({ day, reservedCostUsd: reservation })
      .onConflictDoUpdate({
        target: dailyBudgets.day,
        set: {
          reservedCostUsd: sql`${dailyBudgets.reservedCostUsd} + ${reservation}`,
        },
      });

    const [event] = await transaction
      .insert(usageEvents)
      .values({
        userId,
        status: "reserved",
        model,
        estimatedCostUsd: reservation,
      })
      .returning({ id: usageEvents.id });

    if (!event) {
      throw new Error("Failed to reserve generation usage.");
    }

    return {
      ok: true as const,
      eventId: event.id,
      day,
      reservedCostUsd: reservation,
    };
  });
}

export async function settleGeneration<T>(input: {
  userId: string;
  eventId: string;
  day: string;
  reservedCostUsd: string;
  status: "completed" | "failed";
  promptTokens?: number;
  completionTokens?: number;
  onCompleted?: (transaction: Transaction) => Promise<T>;
}) {
  const promptTokens = input.promptTokens ?? 0;
  const completionTokens = input.completionTokens ?? 0;
  const actualCost =
    input.status === "completed"
      ? estimateCost(promptTokens, completionTokens)
      : input.reservedCostUsd;
  const adjustment = Number(actualCost) - Number(input.reservedCostUsd);

  return withUserContext(input.userId, async (transaction) => {
    await transaction.execute(
      sql`select pg_advisory_xact_lock(hashtext('ai_studio_global_budget'))`,
    );
    const result =
      input.status === "completed" && input.onCompleted
        ? await input.onCompleted(transaction)
        : undefined;
    await transaction
      .update(usageEvents)
      .set({
        status: input.status,
        promptTokens,
        completionTokens,
        estimatedCostUsd: actualCost,
      })
      .where(
        and(eq(usageEvents.id, input.eventId), eq(usageEvents.userId, input.userId)),
      );

    if (adjustment !== 0) {
      await transaction
        .update(dailyBudgets)
        .set({
          reservedCostUsd: sql`${dailyBudgets.reservedCostUsd} + ${adjustment.toFixed(6)}`,
        })
        .where(eq(dailyBudgets.day, input.day));
    }
    return result;
  });
}
