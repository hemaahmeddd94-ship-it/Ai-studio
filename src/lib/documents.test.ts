import { describe, expect, it } from "vitest";
import {
  chunkDocument,
  maximumChunkCharacters,
  maximumDocumentCharacters,
} from "@/lib/documents";

describe("document chunking", () => {
  it("preserves source offsets and keeps overlapping chunks within the limit", () => {
    const text = `${"A paragraph with reliable words. ".repeat(120)}\n${"Second source section. ".repeat(100)}`;
    const chunks = chunkDocument(text);

    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      expect(text.indexOf(chunk.content, chunk.start)).toBe(chunk.start);
      expect(text.slice(chunk.start, chunk.end)).toBe(chunk.content);
      expect(chunk.content.length).toBeLessThanOrEqual(maximumChunkCharacters);
    }
    expect(chunks[1]!.start).toBeLessThan(chunks[0]!.end);
  });

  it("rejects empty and oversized document input", () => {
    expect(() => chunkDocument(" \n\t ")).toThrow();
    expect(() => chunkDocument("x".repeat(maximumDocumentCharacters + 1))).toThrow();
  });
});
