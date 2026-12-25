export const maximumDocumentCharacters = 50_000;
export const maximumChunkCharacters = 2_400;
const chunkOverlapCharacters = 240;

export type DocumentChunk = {
  index: number;
  content: string;
  start: number;
  end: number;
};

export function chunkDocument(source: string): DocumentChunk[] {
  const text = source.trim();
  if (!text || text.length > maximumDocumentCharacters) {
    throw new Error(
      `Document text must contain 1–${maximumDocumentCharacters.toLocaleString()} characters.`,
    );
  }
  const sourceOffset = source.indexOf(text);

  const chunks: DocumentChunk[] = [];
  let start = 0;
  while (start < text.length) {
    const hardEnd = Math.min(start + maximumChunkCharacters, text.length);
    let end = hardEnd;
    if (hardEnd < text.length) {
      const lineBreak = text.lastIndexOf("\n", hardEnd);
      const wordBreak = text.lastIndexOf(" ", hardEnd);
      const boundary = Math.max(lineBreak, wordBreak);
      if (boundary > start + maximumChunkCharacters * 0.6) {
        end = boundary;
      }
    }

    const content = text.slice(start, end).trim();
    if (content) {
      const contentStart = text.indexOf(content, start);
      chunks.push({
        index: chunks.length,
        content,
        start: sourceOffset + contentStart,
        end: sourceOffset + contentStart + content.length,
      });
    }

    if (end >= text.length) {
      break;
    }

    start = Math.max(end - chunkOverlapCharacters, start + 1);
    while (start < end && /\s/.test(text[start] ?? "")) {
      start += 1;
    }
  }

  return chunks;
}
