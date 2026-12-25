import { afterEach, describe, expect, it, vi } from "vitest";
import {
  reportGeminiProviderError,
  reportOperationalError,
  reportUnhandledRequestError,
} from "@/lib/operational";

describe("safe operational error reporting", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("reports categories and error metadata without exception messages", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    reportOperationalError(
      "database",
      Object.assign(new Error("private record contents"), {
        statusCode: 503,
      }),
    );

    const event = JSON.parse(String(log.mock.calls[0]?.[0])) as {
      category: string;
      errorType: string;
      statusCode: number;
      errorId: string;
    };
    expect(event).toMatchObject({
      category: "database",
      errorType: "Error",
      statusCode: 503,
    });
    expect(event.errorId).toBeTruthy();
    expect(String(log.mock.calls[0]?.[0])).not.toContain("private record contents");
  });

  it("classifies unhandled database errors using safe route metadata", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    reportUnhandledRequestError(
      Object.assign(new Error("private query data"), { code: "23505" }),
      {
        method: "POST",
        routePath: "/api/projects/[projectId]/records",
        routeType: "route",
      },
    );

    const categoryEvent = JSON.parse(String(log.mock.calls[0]?.[0])) as {
      category: string;
    };
    const requestEvent = JSON.parse(String(log.mock.calls[1]?.[0])) as {
      route: string;
    };
    expect(categoryEvent.category).toBe("database");
    expect(requestEvent.route).toBe("/api/projects/[projectId]/records");
    expect(String(log.mock.calls)).not.toContain("private query data");
  });

  it("logs provider response messages while redacting API keys", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const apiKey = "test-gemini-api-key";
    vi.stubEnv("GEMINI_API_KEY", apiKey);
    const error = Object.assign(new Error("HTTP response"), {
      statusCode: 403,
      responseBody: JSON.stringify({
        error: {
          code: 403,
          message: `API key rejected: ${apiKey}`,
          status: "PERMISSION_DENIED",
        },
      }),
    });

    reportGeminiProviderError("application", error);

    const event = JSON.parse(String(log.mock.calls[0]?.[0])) as {
      provider: string;
      providerMessage: string;
      statusCode: number;
    };
    expect(event).toMatchObject({
      provider: "gemini",
      providerMessage: "API key rejected: [REDACTED_API_KEY]",
      providerCode: 403,
      providerStatus: "PERMISSION_DENIED",
      statusCode: 403,
    });
    expect(String(log.mock.calls[0]?.[0])).not.toContain(apiKey);
  });
});
