import { describe, expect, it, vi } from "vitest";
import {
  GoogleRateLimitError,
  withGoogleRateLimitBackoff,
} from "@/lib/generation/google-retry";

describe("Google request backoff", () => {
  it("retries 429 responses with bounded backoff and succeeds", async () => {
    const sleep = vi.fn(async () => undefined);
    const operation = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce({ statusCode: 429 })
      .mockRejectedValueOnce({
        statusCode: 429,
        responseHeaders: { "Retry-After": "2" },
      })
      .mockResolvedValue("ok");

    await expect(withGoogleRateLimitBackoff(operation, sleep)).resolves.toBe("ok");
    expect(operation).toHaveBeenCalledTimes(3);
    expect(sleep.mock.calls).toEqual([[500], [2_000]]);
  });

  it("surfaces a clear rate-limit error after retries are exhausted", async () => {
    const operation = vi.fn<() => Promise<never>>().mockRejectedValue({
      statusCode: 429,
    });

    await expect(
      withGoogleRateLimitBackoff(operation, async () => undefined),
    ).rejects.toBeInstanceOf(GoogleRateLimitError);
    expect(operation).toHaveBeenCalledTimes(3);
  });

  it("does not retry other provider errors", async () => {
    const error = new Error("provider unavailable");
    const operation = vi.fn<() => Promise<never>>().mockRejectedValue(error);
    const sleep = vi.fn(async () => undefined);

    await expect(withGoogleRateLimitBackoff(operation, sleep)).rejects.toBe(error);
    expect(operation).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });
});
