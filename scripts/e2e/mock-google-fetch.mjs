const originalFetch = globalThis.fetch.bind(globalThis);
const demoSpec = {
  version: 1,
  title: "Renewal radar",
  description: "A calm, focused view of the customer renewals that need you.",
  collection: {
    singular: "renewal",
    plural: "renewals",
    fields: [
      { key: "company", label: "Company", type: "text", required: true },
      { key: "owner", label: "Account owner", type: "text", required: true },
      { key: "value", label: "Contract value", type: "number", required: true },
      { key: "renewal_date", label: "Renewal date", type: "date", required: true },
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

function textFromBody(body) {
  return (body.contents ?? [])
    .flatMap((content) => content.parts ?? [])
    .map((part) => part.text ?? "")
    .join("\n");
}

function refinementSpec(text) {
  const startMarker = "Current AppSpec:\n";
  const endMarker = "\n\nRequested refinement:";
  const start = text.indexOf(startMarker);
  const end = text.indexOf(endMarker, start);
  if (start < 0 || end < 0) {
    return null;
  }
  try {
    return JSON.parse(text.slice(start + startMarker.length, end));
  } catch {
    return null;
  }
}

globalThis.fetch = async (input, init) => {
  const request = new Request(input, init);
  const url = new URL(request.url);
  if (url.hostname !== "generativelanguage.googleapis.com") {
    return originalFetch(input, init);
  }

  const body = await request.clone().json();
  if (url.pathname.endsWith(":batchEmbedContents")) {
    const requests = body.requests ?? [];
    return Response.json({
      embeddings: requests.map(() => ({
        values: Array.from({ length: 1536 }, (_, index) =>
          index === 0 ? 1 : 0,
        ),
      })),
      usageMetadata: { promptTokenCount: 8 },
    });
  }

  if (url.pathname.endsWith(":generateContent")) {
    const prompt = textFromBody(body);
    const embeddedSpec = refinementSpec(prompt);
    const hasDocumentEvidence = prompt.includes("DOCUMENT ");
    const result = prompt.includes("Question:")
      ? {
          answer: hasDocumentEvidence
            ? "The uploaded policy gives a 7% early renewal discount."
            : "Signal Garden Test Co renews for $5,000.",
          sourceNumbers: [1],
        }
      : embeddedSpec ?? demoSpec;
    return Response.json({
      candidates: [
        {
          content: {
            role: "model",
            parts: [{ text: JSON.stringify(result) }],
          },
          finishReason: "STOP",
        },
      ],
      usageMetadata: { promptTokenCount: 30, candidatesTokenCount: 20 },
    });
  }

  throw new Error(`The local E2E mock does not handle Gemini route ${url.pathname}.`);
};

