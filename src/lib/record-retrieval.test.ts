import { describe, expect, it } from "vitest";
import { demoAppSpec, demoRecords } from "@/lib/app-spec";
import { rankRelevantRecords } from "@/lib/record-retrieval";

describe("saved-record assistant retrieval", () => {
  it("returns matching records with field-aware, bounded attribution", () => {
    const results = rankRelevantRecords(
      "Which company is at risk for renewal?",
      demoRecords.map((data, index) => ({
        id: `record-${index}`,
        data,
        createdAt: new Date(index),
      })),
      demoAppSpec,
    );

    expect(results.length).toBeGreaterThan(0);
    expect(results.length).toBeLessThanOrEqual(5);
    expect(results[0]).toMatchObject({
      id: "record-2",
      label: "Kindred Health",
    });
    expect(results[0]?.excerpt).toContain("Health: At risk");
  });

  it("does not send irrelevant records to the model", () => {
    expect(
      rankRelevantRecords("What is the weather today?", [
        {
          id: "record-1",
          data: demoRecords[0]!,
          createdAt: new Date(),
        },
      ], demoAppSpec),
    ).toEqual([]);
  });
});
