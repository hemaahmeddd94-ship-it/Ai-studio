export class GoogleRateLimitError extends Error {
  readonly statusCode = 429;

  constructor(cause: unknown) {
    super(
      "Google Gemini is rate-limiting requests. Please wait a minute and try again.",
      { cause },
    );
    this.name = "GoogleRateLimitError";
  }
}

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

function getRetryAfterMs(error: unknown, fallbackMs: number) {
  if (typeof error !== "object" || error === null || !("responseHeaders" in error)) {
    return fallbackMs;
  }

  const headers = error.responseHeaders;
  if (typeof headers !== "object" || headers === null) {
    return fallbackMs;
  }

  const value = Object.entries(headers).find(
    ([name]) => name.toLowerCase() === "retry-after",
  )?.[1];
  if (typeof value !== "string") {
    return fallbackMs;
  }

  const seconds = Number(value);
  const delay = Number.isFinite(seconds)
    ? seconds * 1000
    : Date.parse(value) - Date.now();
  return Number.isFinite(delay) && delay > 0
    ? Math.min(delay, 5_000)
    : fallbackMs;
}

export async function withGoogleRateLimitBackoff<T>(
  operation: () => Promise<T>,
  sleep: (milliseconds: number) => Promise<void> = (milliseconds) =>
    new Promise((resolve) => setTimeout(resolve, milliseconds)),
) {
  const retryDelays = [500, 1_000] as const;

  for (let attempt = 0; ; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      if (getStatusCode(error) !== 429) {
        throw error;
      }
      const fallback = retryDelays[attempt];
      if (fallback === undefined) {
        throw new GoogleRateLimitError(error);
      }
      await sleep(getRetryAfterMs(error, fallback));
    }
  }
}
