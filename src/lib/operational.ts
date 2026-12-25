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

function getPostgresCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null) {
    return undefined;
  }
  if ("code" in error && typeof error.code === "string" && /^[0-9A-Z]{5}$/.test(error.code)) {
    return error.code;
  }
  return "cause" in error ? getPostgresCode(error.cause) : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function readProviderResponse(responseBody: string) {
  try {
    const body: unknown = JSON.parse(responseBody);
    if (!isRecord(body) || !isRecord(body.error)) {
      return undefined;
    }
    return {
      message:
        typeof body.error.message === "string"
          ? body.error.message
          : undefined,
      code: typeof body.error.code === "number" ? body.error.code : undefined,
      status:
        typeof body.error.status === "string"
          ? body.error.status
          : undefined,
    };
  } catch (error) {
    if (error instanceof SyntaxError) {
      return undefined;
    }
    throw error;
  }
}

function redactProviderMessage(message: string) {
  const apiKey = process.env.GEMINI_API_KEY;
  const withoutConfiguredKey = apiKey
    ? message.replaceAll(apiKey, "[REDACTED_API_KEY]")
    : message;
  return withoutConfiguredKey
    .replace(/\bAIza[0-9A-Za-z_-]{20,}\b/g, "[REDACTED_API_KEY]")
    .replace(
      /((?:x-goog-api-key|api[-_ ]?key|authorization)\s*[:=]\s*)(?:"[^"]*"|'[^']*'|[^\s,;}"']+)/gi,
      "$1[REDACTED]",
    )
    .replace(/\bBearer\s+\S+/gi, "Bearer [REDACTED]")
    .slice(0, 1_000);
}

function getProviderDiagnostics(error: unknown) {
  const seen = new Set<object>();
  let current = error;
  while (isRecord(current) && !seen.has(current)) {
    seen.add(current);
    if (typeof current.responseBody === "string") {
      const response = readProviderResponse(current.responseBody);
      if (response) {
        return {
          providerCode: response.code,
          providerStatus: response.status,
          providerMessage: response.message
            ? redactProviderMessage(response.message)
            : undefined,
        };
      }
    }
    if (current.cause !== undefined) {
      current = current.cause;
      continue;
    }
    return {
      providerMessage:
        typeof current.message === "string"
          ? redactProviderMessage(current.message)
          : undefined,
    };
  }
  return {};
}

export function reportOperationalError(
  category: "application" | "database" | "gemini_rate_limit" | "ai_budget",
  error?: unknown,
  context?: { operation: "document_persistence" },
) {
  const errorId = globalThis.crypto.randomUUID();
  console.error(
    JSON.stringify({
      level: "error",
      category,
      errorId,
      errorType: error instanceof Error ? error.name : "UnknownError",
      statusCode: getStatusCode(error),
      databaseCode: getPostgresCode(error),
      ...(context ? { operation: context.operation } : {}),
    }),
  );
  return errorId;
}

export function reportGeminiProviderError(
  category: "application" | "gemini_rate_limit",
  error: unknown,
) {
  const errorId = globalThis.crypto.randomUUID();
  const providerDiagnostics = getProviderDiagnostics(error);
  console.error(
    JSON.stringify({
      level: "error",
      category,
      errorId,
      provider: "gemini",
      errorType: error instanceof Error ? error.name : "UnknownError",
      statusCode: getStatusCode(error),
      ...providerDiagnostics,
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
