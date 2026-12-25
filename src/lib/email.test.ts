import { afterEach, describe, expect, it, vi } from "vitest";
import { sendTransactionalEmail } from "@/lib/email";

describe("transactional account email", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("sends text-only messages through the configured email provider", async () => {
    vi.stubEnv("RESEND_API_KEY", "test-email-key");
    vi.stubEnv("EMAIL_FROM", "AI Studio <test@example.test>");
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await sendTransactionalEmail({
      to: "person@example.test",
      subject: "Verify your account",
      text: "Use this one-time link to verify your email.",
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.resend.com/emails",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          authorization: "Bearer test-email-key",
        }),
        body: JSON.stringify({
          from: "AI Studio <test@example.test>",
          to: ["person@example.test"],
          subject: "Verify your account",
          text: "Use this one-time link to verify your email.",
        }),
      }),
    );
  });

  it("fails explicitly when email delivery is not configured", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    vi.stubEnv("EMAIL_FROM", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      sendTransactionalEmail({
        to: "person@example.test",
        subject: "Verify your account",
        text: "A verification link.",
      }),
    ).rejects.toThrow("RESEND_API_KEY and EMAIL_FROM are required");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("prints a verification link in development when email is not configured", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("RESEND_API_KEY", "");
    vi.stubEnv("EMAIL_FROM", "");
    const fetchMock = vi.fn();
    const logMock = vi.spyOn(console, "info").mockImplementation(() => {});
    vi.stubGlobal("fetch", fetchMock);

    await sendTransactionalEmail({
      to: "person@example.test",
      subject: "Verify your account",
      text: "Verify your email.",
      developmentLink: "http://localhost:3000/verify?token=local-test-token",
    });

    expect(logMock).toHaveBeenCalledWith(
      "Development-only email link:",
      "http://localhost:3000/verify?token=local-test-token",
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("does not print verification links outside development", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("RESEND_API_KEY", "");
    vi.stubEnv("EMAIL_FROM", "");
    const logMock = vi.spyOn(console, "info").mockImplementation(() => {});

    await expect(
      sendTransactionalEmail({
        to: "person@example.test",
        subject: "Verify your account",
        text: "Verify your email.",
        developmentLink: "https://example.test/verify?token=local-test-token",
      }),
    ).rejects.toThrow("RESEND_API_KEY and EMAIL_FROM are required");
    expect(logMock).not.toHaveBeenCalled();
  });
});
