function getStatusCode(error: unknown): number | undefined {
  if (typeof error !== "object" || error === null) {
    return undefined;
  }
  if ("statusCode" in error && typeof error.statusCode === "number") {
    return error.statusCode;
  }
  if ("status" in error && typeof error.status === "number") {
    return error.status;
  }
  return "cause" in error ? getStatusCode(error.cause) : undefined;
}

function hasPostgresCode(error: unknown): boolean {
  if (typeof error !== "object" || error === null) {
    return false;
  }
  if ("code" in error && typeof error.code === "string" && /^[0-9A-Z]{5}$/.test(error.code)) {
    return true;
  }
  return "cause" in error && hasPostgresCode(error.cause);
}

export function reportOperationalError(
  category: "application" | "database" | "gemini_rate_limit" | "ai_budget",
  error?: unknown,
) {
  const errorId = globalThis.crypto.randomUUID();
  console.error(
    JSON.stringify({
      level: "error",
      category,
      errorId,
      errorType: error instanceof Error ? error.name : "UnknownError",
      statusCode: getStatusCode(error),
    }),
  );
  return errorId;
}

export function reportUnhandledRequestError(
  error: unknown,
  context: { method: string; routePath: string; routeType: string },
) {
  const category = hasPostgresCode(error) ? "database" : "application";
  const errorId = reportOperationalError(category, error);
  console.error(
    JSON.stringify({
      level: "error",
      event: "request_failed",
      errorId,
      method: context.method,
      route: context.routePath,
      routeType: context.routeType,
    }),
  );
}
