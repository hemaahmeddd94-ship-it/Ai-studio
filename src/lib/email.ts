import { reportOperationalError } from "@/lib/operational";
import { writeFileSync } from "node:fs";

export async function sendTransactionalEmail(input: {
  to: string;
  subject: string;
  text: string;
  developmentLink?: string;
}) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) {
    if (process.env.NODE_ENV === "development" && input.developmentLink) {
      const verificationFile = process.env.E2E_VERIFICATION_FILE;
      if (verificationFile) {
        writeFileSync(verificationFile, input.developmentLink, {
          encoding: "utf8",
          mode: 0o600,
        });
        return;
      }
      console.info("Development-only email link:", input.developmentLink);
      return;
    }
    throw new Error("RESEND_API_KEY and EMAIL_FROM are required to send account email.");
  }

  let response: Response;
  try {
    response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [input.to],
        subject: input.subject,
        text: input.text,
      }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    reportOperationalError("application", error);
    throw new Error("The account email service is unavailable.");
  }

  if (!response.ok) {
    reportOperationalError("application", {
      name: "EmailDeliveryError",
      statusCode: response.status,
    });
    throw new Error("The account email could not be delivered.");
  }
}
