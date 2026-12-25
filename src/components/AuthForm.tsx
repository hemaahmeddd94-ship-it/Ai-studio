"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth-client";

export function AuthForm({ mode }: { mode: "sign-in" | "sign-up" }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");
    setPending(true);

    const values = new FormData(event.currentTarget);
    const email = String(values.get("email") ?? "").trim();
    setEmail(email);
    const password = String(values.get("password") ?? "");

    try {
      if (mode === "sign-up") {
        const name = String(values.get("name") ?? "").trim();
        const result = await authClient.signUp.email({
          name,
          email,
          password,
        });
        if (result.error) {
          setError(result.error.message ?? "Your account could not be created.");
          return;
        }
        setSuccess("Your account is ready. Check your email to verify it before signing in.");
        return;
      } else {
        const result = await authClient.signIn.email({ email, password });
        if (result.error) {
          setError(result.error.message ?? "Those sign-in details were not accepted.");
          return;
        }
      }

      router.push("/");
      router.refresh();
    } catch (authError) {
      setError(
        authError instanceof Error
          ? authError.message
          : "Authentication is temporarily unavailable.",
      );
    } finally {
      setPending(false);
    }
  }

  async function resendVerification() {
    setError("");
    setSuccess("");
    setPending(true);
    try {
      const result = await authClient.sendVerificationEmail({
        email,
        callbackURL: "/",
      });
      if (result.error) {
        throw new Error(result.error.message ?? "A verification email could not be sent.");
      }
      setSuccess("If that address needs verification, a new link has been sent.");
    } catch (authError) {
      setError(
        authError instanceof Error
          ? authError.message
          : "A verification email could not be sent.",
      );
    } finally {
      setPending(false);
    }
  }

  const isSignUp = mode === "sign-up";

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
        <Link className="auth-back" href="/">
          <span aria-hidden="true">←</span> Back to AI Studio
        </Link>
        <span className="auth-spark" aria-hidden="true">✳</span>
        <p className="eyebrow">{isSignUp ? "YOUR PRIVATE WORKSPACE" : "WELCOME BACK"}</p>
        <h1>{isSignUp ? "Make room for better work." : "Pick up where you left off."}</h1>
        <p className="auth-intro">
          {isSignUp
            ? "Create an account to generate tools and save your app data privately."
            : "Sign in to open your apps and saved records."}
        </p>

        <form className="auth-form" onSubmit={submit}>
          {isSignUp && (
            <label className="field-label">
              <span>Your name</span>
              <input
                autoComplete="name"
                className="field-input"
                maxLength={80}
                minLength={2}
                name="name"
                placeholder="Ibrahim Ahmed"
                required
              />
            </label>
          )}
          <label className="field-label">
            <span>Email address</span>
            <input
              autoComplete="email"
              className="field-input"
              maxLength={254}
              name="email"
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@company.com"
              required
              type="email"
            />
          </label>
          <label className="field-label">
            <span>Password</span>
            <input
              autoComplete={isSignUp ? "new-password" : "current-password"}
              className="field-input"
              minLength={8}
              name="password"
              placeholder={isSignUp ? "At least 8 characters" : "Your password"}
              required
              type="password"
            />
          </label>
          {error && <p className="auth-error" role="alert">{error}</p>}
          {success && <p className="auth-success" role="status">{success}</p>}
          <button className="button button-primary auth-submit" disabled={pending}>
            {pending
              ? "One moment…"
              : isSignUp
                ? "Create my account"
                : "Sign in"}
            {!pending && <span aria-hidden="true">↗</span>}
          </button>
        </form>
        {!isSignUp && (
          <div className="auth-extra-actions">
            <Link href="/forgot-password">Forgot your password?</Link>
            <button
              className="text-button"
              disabled={pending || !email}
              onClick={() => void resendVerification()}
              type="button"
            >
              Resend verification email
            </button>
          </div>
        )}
        <p className="auth-switch">
          {isSignUp ? "Already have an account?" : "New to AI Studio?"}{" "}
          <Link href={isSignUp ? "/login" : "/signup"}>
            {isSignUp ? "Sign in" : "Create an account"}
          </Link>
        </p>
        <p className="auth-privacy">
          Your apps and records are private to your account. No organizations,
          roles, or billing.
        </p>
      </section>
      <footer className="auth-footer">
        Built by{" "}
        <a
          href="https://github.com/IbrahimAhmed94i"
          rel="noreferrer"
          target="_blank"
        >
          Ibrahim Ahmed Ibrahim Eissa
        </a>
      </footer>
    </main>
  );
}
