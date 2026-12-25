import { afterEach, describe, expect, it, vi } from "vitest";
import {
  reportOperationalError,
  reportUnhandledRequestError,
} from "@/lib/operational";

describe("safe operational error reporting", () => {
  afterEach(() => {
    vi.restoreAllMocks();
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
});
