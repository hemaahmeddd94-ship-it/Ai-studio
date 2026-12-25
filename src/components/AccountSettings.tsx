"use client";

import Link from "next/link";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";

export function AccountSettings() {
  const { data: session } = authClient.useSession();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function resendVerification() {
    if (!session?.user.email) {
      return;
    }
    setPending(true);
    setMessage("");
    setError("");
    try {
      const result = await authClient.sendVerificationEmail({
        email: session.user.email,
        callbackURL: "/",
      });
      if (result.error) {
        throw new Error(result.error.message ?? "A verification email could not be sent.");
      }
      setMessage("A new verification link has been sent.");
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "A verification email could not be sent.",
      );
    } finally {
      setPending(false);
    }
  }

  async function requestDeletion() {
    if (
      !window.confirm(
        "Request permanent deletion of your account, apps, records, documents, tokens, and usage history?",
      )
    ) {
      return;
    }
    setPending(true);
    setMessage("");
    setError("");
    try {
      const result = await authClient.deleteUser({
        callbackURL: window.location.origin,
      });
      if (result.error) {
        throw new Error(result.error.message ?? "The deletion request could not be sent.");
      }
      setMessage("Check your email to confirm permanent account and data deletion.");
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "The deletion request could not be sent.",
      );
    } finally {
      setPending(false);
    }
  }

  if (!session) {
    return (
      <section className="settings-card">
        <p>Sign in to manage your account.</p>
        <Link className="button button-primary" href="/login">Sign in</Link>
      </section>
    );
  }

  return (
    <section className="settings-card account-settings" aria-labelledby="account-heading">
      <div className="settings-section-heading">
        <span className="settings-icon" aria-hidden="true">@</span>
        <div>
          <p className="eyebrow">ACCOUNT SECURITY</p>
          <h2 id="account-heading">Email and account</h2>
        </div>
      </div>
      <p>{session.user.email}</p>
      <p>
        Email status:{" "}
        <strong>{session.user.emailVerified ? "Verified" : "Not verified"}</strong>
      </p>
      {!session.user.emailVerified && (
        <button
          className="button button-outline"
          disabled={pending}
          onClick={() => void resendVerification()}
          type="button"
        >
          Resend verification email
        </button>
      )}
      <Link href="/forgot-password">Reset password</Link>
      <div>
        <h3>Delete account and data</h3>
        <p>
          This permanently removes your apps, records, documents, MCP tokens, and
          usage history after you confirm the email request.
        </p>
        <button
          className="button button-outline"
          disabled={pending}
          onClick={() => void requestDeletion()}
          type="button"
        >
          {pending ? "Please wait…" : "Request account deletion"}
        </button>
      </div>
      {message && <p className="auth-success" role="status">{message}</p>}
      {error && <p className="auth-error" role="alert">{error}</p>}
    </section>
  );
}
