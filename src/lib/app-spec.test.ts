import { describe, expect, it } from "vitest";
import type { AppSpec } from "@/lib/app-spec";
import {
  AppSpecSchema,
  checkAppSpecCompatibility,
  createRecordSchema,
  demoAppSpec,
} from "@/lib/app-spec";

describe("AppSpec validation", () => {
  it("accepts the seeded app definition", () => {
    expect(AppSpecSchema.safeParse(demoAppSpec).success).toBe(true);
  });

  it("rejects executable fields and duplicate field keys", () => {
    expect(
      AppSpecSchema.safeParse({
        ...demoAppSpec,
        sourceCode: "alert(1)",
      }).success,
    ).toBe(false);

    expect(
      AppSpecSchema.safeParse({
        ...demoAppSpec,
        collection: {
          ...demoAppSpec.collection,
          fields: [
            ...demoAppSpec.collection.fields,
            demoAppSpec.collection.fields[0],
          ],
        },
      }).success,
    ).toBe(false);
  });
});

describe("record validation", () => {
  const schema = createRecordSchema(demoAppSpec);

  it("validates each supported value and rejects unknown keys", () => {
    expect(
      schema.safeParse({
        company: "Acme",
        owner: "Taylor",
        value: 12_000,
        renewal_date: "2026-10-18",
        status: "On track",
      }).success,
    ).toBe(true);

    expect(
      schema.safeParse({
        company: "Acme",
        owner: "Taylor",
        value: "12000",
        renewal_date: "not-a-date",
        status: "Not an option",
        unexpected: "ignored?",
      }).success,
    ).toBe(false);
  });
});

describe("app version compatibility", () => {
  it("allows additive optional fields while retaining saved records", () => {
    const next: AppSpec = {
      ...demoAppSpec,
      collection: {
        ...demoAppSpec.collection,
        fields: [
          ...demoAppSpec.collection.fields,
          { key: "notes", label: "Notes", type: "text", required: false },
        ],
      },
    };
    const result = checkAppSpecCompatibility(demoAppSpec, next, [
      {
        company: "Acme",
        owner: "Taylor",
        value: 12000,
        renewal_date: "2026-10-18",
        status: "On track",
      },
    ]);

    expect(result).toEqual({ compatible: true, problems: [] });
  });

  it("rejects removing or changing an existing field and invalidating saved data", () => {
    const incompatible: AppSpec = {
      ...demoAppSpec,
      collection: {
        ...demoAppSpec.collection,
        fields: demoAppSpec.collection.fields
          .filter((field) => field.key !== "owner")
          .map((field) =>
            field.key === "company"
              ? { ...field, type: "number" as const }
              : field,
          ),
      },
    };
    const result = checkAppSpecCompatibility(demoAppSpec, incompatible, [
      {
        company: "Acme",
        owner: "Taylor",
        value: 12000,
        renewal_date: "2026-10-18",
        status: "On track",
      },
    ]);

    expect(result.compatible).toBe(false);
    expect(result.problems.join(" ")).toContain('Keep the existing "Account owner" field.');
    expect(result.problems.join(" ")).toContain('"Company" cannot change from text to number.');
  });
});
