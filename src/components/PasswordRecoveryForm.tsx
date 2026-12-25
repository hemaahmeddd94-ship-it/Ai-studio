"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth-client";

export function PasswordRecoveryForm() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? undefined;
  const invalidLink = searchParams.get("error") === "INVALID_TOKEN";
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");
    setPending(true);
    const values = new FormData(event.currentTarget);

    try {
      if (token) {
        const password = String(values.get("password") ?? "");
        const result = await authClient.resetPassword({
          newPassword: password,
          token,
        });
        if (result.error) {
          throw new Error(result.error.message ?? "The password could not be reset.");
        }
        setSuccess("Your password has been reset. You can now sign in.");
      } else {
        const email = String(values.get("email") ?? "").trim();
        const result = await authClient.requestPasswordReset({
          email,
          redirectTo: `${window.location.origin}/forgot-password`,
        });
        if (result.error) {
          throw new Error(result.error.message ?? "A reset email could not be sent.");
        }
        setSuccess("If an account exists for that address, a reset link has been sent.");
      }
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "The account request could not be completed.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="auth-shell">
      <Link className="brand auth-brand" href="/">
        <span className="brand-mark" aria-hidden="true">
          <span /><span /><span /><span />
        </span>
        <span>
          <strong>AI Studio</strong>
          <small>APP BUILDER</small>
        </span>
      </Link>
      <section className="auth-card">
        <Link className="auth-back" href="/login">
          <span aria-hidden="true">←</span> Back to sign in
        </Link>
        <p className="eyebrow">ACCOUNT RECOVERY</p>
        <h1>{token ? "Choose a new password." : "Reset your password."}</h1>
        {invalidLink && (
          <p className="auth-error" role="alert">
            This reset link is invalid or expired. Request a new one below.
          </p>
        )}
        <form className="auth-form" onSubmit={submit}>
          {token ? (
            <label className="field-label">
              <span>New password</span>
              <input
                autoComplete="new-password"
                className="field-input"
                minLength={8}
                maxLength={128}
                name="password"
                required
                type="password"
              />
            </label>
          ) : (
            <label className="field-label">
              <span>Email address</span>
              <input
                autoComplete="email"
                className="field-input"
                maxLength={254}
                name="email"
                required
                type="email"
              />
            </label>
          )}
          {error && <p className="auth-error" role="alert">{error}</p>}
          {success && <p className="auth-success" role="status">{success}</p>}
          <button className="button button-primary auth-submit" disabled={pending}>
            {pending ? "One moment…" : token ? "Reset password" : "Send reset link"}
          </button>
        </form>
        <p className="auth-switch">
          <Link href="/login">Return to sign in</Link>
        </p>
      </section>
    </main>
  );
}
