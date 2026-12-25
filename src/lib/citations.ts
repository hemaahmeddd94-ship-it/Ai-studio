export type SourceChunk = {
  id: string;
  filename: string;
  content: string;
  sourceStart: number;
  sourceEnd: number;
};

export type Citation = {
  sourceNumber: number;
  documentId: string;
  filename: string;
  excerpt: string;
  start: number;
  end: number;
};

export function createCitations(
  sources: SourceChunk[],
  requestedNumbers: number[],
): Citation[] {
  const uniqueNumbers = [...new Set(requestedNumbers)];
  return uniqueNumbers.flatMap((sourceNumber) => {
    const source = sources[sourceNumber - 1];
    if (!source) {
      return [];
    }
    return [
      {
        sourceNumber,
        documentId: source.id,
        filename: source.filename,
        excerpt: source.content,
        start: source.sourceStart,
        end: source.sourceEnd,
      },
    ];
  });
}
