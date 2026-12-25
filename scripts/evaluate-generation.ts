import { randomUUID } from "node:crypto";
import { closeDb } from "../src/lib/db";
import {
  appSpecEvaluationCases,
  scoreAppSpecCase,
} from "../src/lib/evaluation-cases";
import { getAppSpecProvider } from "../src/lib/generation/provider";
import { reserveGeneration, settleGeneration } from "../src/lib/usage";

const provider = getAppSpecProvider();
const evaluationUser = `eval-${randomUUID()}`;
const requestIntervalMs = 4_000;
let passed = 0;
let completed = 0;
const failures: string[] = [];

try {
  for (const [index, testCase] of appSpecEvaluationCases.entries()) {
    if (index > 0) {
      await new Promise((resolve) => setTimeout(resolve, requestIntervalMs));
    }
    const reservation = await reserveGeneration(
      evaluationUser,
      provider.modelId,
      { maximumPromptTokens: 10_000, maximumOutputTokens: 1_800 },
    );
    if (!reservation.ok) {
      throw new Error(
        `The evaluation hit the ${reservation.reason} quota after ${completed} cases.`,
      );
    }

    try {
      const result = await provider.generate(testCase.prompt);
      const matched = scoreAppSpecCase(
        testCase.requiredFieldKeywords,
        result.spec.collection.fields,
      );
      const missing = testCase.requiredFieldKeywords.filter(
        (keyword) => !matched.includes(keyword),
      );
      await settleGeneration({
        userId: evaluationUser,
        eventId: reservation.eventId,
        day: reservation.day,
        reservedCostUsd: reservation.reservedCostUsd,
        status: "completed",
        promptTokens: result.promptTokens,
        completionTokens: result.completionTokens,
      });
      completed += 1;
      if (missing.length === 0) {
        passed += 1;
        console.info(`PASS ${testCase.id}`);
      } else {
        failures.push(`${testCase.id}: missing ${missing.join(", ")}`);
        console.info(`FAIL ${testCase.id}: missing ${missing.join(", ")}`);
      }
    } catch (error) {
      failures.push(
        `${testCase.id}: ${error instanceof Error ? error.message : "generation failed"}`,
      );
      try {
        await settleGeneration({
          userId: evaluationUser,
          eventId: reservation.eventId,
          day: reservation.day,
          reservedCostUsd: reservation.reservedCostUsd,
          status: "failed",
        });
      } catch (settlementError) {
        console.error(`Could not settle ${testCase.id}.`, settlementError);
      }
      completed += 1;
      console.info(`FAIL ${testCase.id}`);
    }
  }

  const rate = completed === 0 ? 0 : passed / completed;
  console.info(
    `Generation eval: ${passed}/${completed} passed (${Math.round(rate * 100)}%).`,
  );
  if (completed !== appSpecEvaluationCases.length || rate < 0.8) {
    console.error(failures.join("\n"));
    process.exitCode = 1;
  }
} finally {
  await closeDb();
}
