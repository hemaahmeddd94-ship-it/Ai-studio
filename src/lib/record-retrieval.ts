import type { AppRecord, AppSpec } from "@/lib/app-spec";

export type RecordForRetrieval = {
  id: string;
  data: AppRecord;
  createdAt: Date;
};

const ignoredTerms = new Set([
  "about",
  "after",
  "are",
  "company",
  "before",
  "for",
  "from",
  "have",
  "into",
  "is",
  "which",
  "will",
  "would",
  "that",
  "the",
  "their",
  "there",
  "this",
  "with",
  "when",
  "what",
  "your",
]);

function terms(value: string) {
  return new Set(
    value
      .toLowerCase()
      .match(/[\p{L}\p{N}]{2,}/gu)
      ?.filter((term) => !ignoredTerms.has(term)) ?? [],
  );
}

export function rankRelevantRecords(
  question: string,
  records: RecordForRetrieval[],
  spec: AppSpec,
  limit = 5,
) {
  const questionTerms = terms(question);
  if (questionTerms.size === 0) {
    return [];
  }

  return records
    .map((record, index) => {
      const contents = spec.collection.fields.map((field) => ({
        label: field.label,
        value: record.data[field.key],
      }));
      const searchable = terms(
        contents
          .map(({ label, value }) => `${label} ${String(value ?? "")}`)
          .join(" "),
      );
      const score = [...questionTerms].reduce(
        (total, term) => total + Number(searchable.has(term)),
        0,
      );
      return { record, index, score, contents };
    })
    .filter((item) => item.score > 0)
    .sort((left, right) => right.score - left.score || left.index - right.index)
    .slice(0, limit)
    .map(({ record, contents }) => ({
      id: record.id,
      label: String(record.data[spec.collection.fields[0]!.key] ?? "Saved record")
        .slice(0, 80),
      excerpt: contents
        .map(({ label, value }) => `${label}: ${String(value ?? "—")}`)
        .join("; ")
        .slice(0, 1_000),
    }));
}
