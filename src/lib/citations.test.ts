import { describe, expect, it } from "vitest";
import { createCitations } from "@/lib/citations";

describe("citation validation", () => {
  it("deduplicates references and discards indexes without a retrieved source", () => {
    const sources = [
      {
        id: "chunk-1",
        filename: "renewals.md",
        content: "The renewal is in October.",
        sourceStart: 12,
        sourceEnd: 39,
      },
    ];

    expect(createCitations(sources, [1, 1, 9])).toEqual([
      {
        sourceNumber: 1,
        documentId: "chunk-1",
        filename: "renewals.md",
        excerpt: "The renewal is in October.",
        start: 12,
        end: 39,
      },
    ]);
  });
});
