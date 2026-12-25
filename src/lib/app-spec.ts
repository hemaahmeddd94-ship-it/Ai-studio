import { z } from "zod";

const fieldKey = z.string().regex(/^[a-z][a-z0-9_]{0,31}$/);
const label = z.string().trim().min(1).max(48);

const textField = z.object({
  key: fieldKey,
  label,
  type: z.literal("text"),
  required: z.boolean(),
});

const numberField = z.object({
  key: fieldKey,
  label,
  type: z.literal("number"),
  required: z.boolean(),
});

const dateField = z.object({
  key: fieldKey,
  label,
  type: z.literal("date"),
  required: z.boolean(),
});

const booleanField = z.object({
  key: fieldKey,
  label,
  type: z.literal("boolean"),
  required: z.boolean(),
});

const statusField = z.object({
  key: fieldKey,
  label,
  type: z.literal("status"),
  required: z.boolean(),
  options: z.array(z.string().trim().min(1).max(32)).min(2).max(8),
});

export const AppFieldSchema = z.discriminatedUnion("type", [
  textField,
  numberField,
  dateField,
  booleanField,
  statusField,
]);

export const AppSpecSchema = z
  .object({
    version: z.literal(1),
    title: z.string().trim().min(2).max(64),
    description: z.string().trim().min(8).max(240),
    collection: z
      .object({
        singular: z.string().trim().min(2).max(48),
        plural: z.string().trim().min(2).max(48),
        fields: z.array(AppFieldSchema).min(2).max(10),
      })
      .strict()
      .refine(
        (collection) =>
          new Set(collection.fields.map((field) => field.key)).size ===
          collection.fields.length,
        { message: "Field keys must be unique.", path: ["fields"] },
      ),
    components: z
      .array(z.enum(["records-table", "record-form"]))
      .min(1)
      .max(2)
      .refine((components) => new Set(components).size === components.length, {
        message: "Components must be unique.",
      }),
    assistantInstructions: z.string().trim().min(8).max(500),
  })
  .strict();

export type AppSpec = z.infer<typeof AppSpecSchema>;
export type AppField = AppSpec["collection"]["fields"][number];
export type AppRecord = Record<string, string | number | boolean | null>;

export const GenerationRequestSchema = z
  .object({
    prompt: z.string().trim().min(12).max(1200),
  })
  .strict();

export function createRecordSchema(spec: AppSpec) {
  const fields = Object.fromEntries(
    spec.collection.fields.map((field) => {
      let value: z.ZodType = z.string().max(500);

      switch (field.type) {
        case "number":
          value = z.number().finite();
          break;
        case "boolean":
          value = z.boolean();
          break;
        case "date":
          value = z.iso.date();
          break;
        case "status":
          value = z.string().refine((item) => field.options.includes(item), {
            message: `Choose one of: ${field.options.join(", ")}`,
          });
          break;
        case "text":
          break;
      }

      return [field.key, field.required ? value : value.nullable().optional()];
    }),
  );

  return z
    .object(fields)
    .strict()
    .transform((record) => record as AppRecord);
}

export const demoAppSpec: AppSpec = {
  version: 1,
  title: "Renewal radar",
  description: "A calm, focused view of the customer renewals that need you.",
  collection: {
    singular: "renewal",
    plural: "renewals",
    fields: [
      { key: "company", label: "Company", type: "text", required: true },
      {
        key: "owner",
        label: "Account owner",
        type: "text",
        required: true,
      },
      {
        key: "value",
        label: "Contract value",
        type: "number",
        required: true,
      },
      {
        key: "renewal_date",
        label: "Renewal date",
        type: "date",
        required: true,
      },
      {
        key: "status",
        label: "Health",
        type: "status",
        required: true,
        options: ["On track", "Needs attention", "At risk"],
      },
    ],
  },
  components: ["records-table", "record-form"],
  assistantInstructions:
    "Summarize renewal risk using the saved records. Never invent customer details.",
};

export const demoRecords: AppRecord[] = [
  {
    company: "Northstar Labs",
    owner: "Maya Chen",
    value: 48000,
    renewal_date: "2027-10-18",
    status: "On track",
  },
  {
    company: "Fieldnote",
    owner: "Andre Lewis",
    value: 26400,
    renewal_date: "2027-08-02",
    status: "Needs attention",
  },
  {
    company: "Kindred Health",
    owner: "Sofia Patel",
    value: 71500,
    renewal_date: "2027-07-24",
    status: "At risk",
  },
];
