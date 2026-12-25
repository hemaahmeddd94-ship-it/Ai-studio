import { describe, expect, it } from "vitest";
import {
  appSpecEvaluationCases,
  scoreAppSpecCase,
} from "@/lib/evaluation-cases";

describe("generation evaluation suite", () => {
  it("contains 20 unique, independently evaluable tool requests", () => {
    expect(appSpecEvaluationCases).toHaveLength(20);
    expect(new Set(appSpecEvaluationCases.map((item) => item.id)).size).toBe(20);
    expect(new Set(appSpecEvaluationCases.map((item) => item.prompt)).size).toBe(20);
  });

  it("scores expected information against validated field names and labels", () => {
    expect(
      scoreAppSpecCase(
        ["renewal", "owner"],
        [
          { key: "renewal_date", label: "Renewal date" },
          { key: "account_owner", label: "Owner" },
        ],
      ),
    ).toEqual(["renewal", "owner"]);
  });
});
