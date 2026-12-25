import { describe, expect, it } from "vitest";
import {
  AppSpecSchema,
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
