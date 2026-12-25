"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth-client";
import { BrandMark } from "@/components/BrandMark";
import {
  localized,
  PreferenceControls,
  useAppPreferences,
} from "@/components/AppPreferences";

export function PasswordRecoveryForm() {
  const { language } = useAppPreferences();
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? undefined;
  const invalidLink = searchParams.get("error") === "INVALID_TOKEN";
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [pending, setPending] = useState(false);
  const t = (english: string, arabic: string) =>
    localized(language, english, arabic);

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
          throw new Error(
            result.error.message ??
              t("The password could not be reset.", "تعذرت إعادة تعيين كلمة المرور."),
          );
        }
        setSuccess(
          t("Your password has been reset. You can now sign in.", "تمت إعادة تعيين كلمة المرور. يمكنك تسجيل الدخول الآن."),
        );
      } else {
        const email = String(values.get("email") ?? "").trim();
        const result = await authClient.requestPasswordReset({
          email,
          redirectTo: `${window.location.origin}/forgot-password`,
        });
        if (result.error) {
          throw new Error(
            result.error.message ??
              t("A reset email could not be sent.", "تعذر إرسال رسالة إعادة التعيين."),
          );
        }
        setSuccess(
          t(
            "If an account exists for that address, a reset link has been sent.",
            "إذا كان هناك حساب بهذا العنوان، فسيُرسل رابط إعادة التعيين.",
          ),
        );
      }
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : t("The account request could not be completed.", "تعذر إكمال طلب الحساب."),
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="auth-shell" id="main-content" tabIndex={-1}>
      <header className="page-brand-row">
        <Link className="brand auth-brand" href="/">
          <BrandMark />
          <span>
            <strong>AI Studio</strong>
            <small>{t("APP BUILDER", "منشئ التطبيقات")}</small>
          </span>
        </Link>
        <PreferenceControls />
      </header>
      <section className="auth-card">
        <Link className="auth-back" href="/login">
          <span aria-hidden="true">←</span> {t("Back to sign in", "العودة لتسجيل الدخول")}
        </Link>
        <p className="eyebrow">{t("ACCOUNT RECOVERY", "استعادة الحساب")}</p>
        <h1>{token ? t("Choose a new password.", "اختر كلمة مرور جديدة.") : t("Reset your password.", "إعادة تعيين كلمة المرور.")}</h1>
        {invalidLink && (
          <p className="auth-error" role="alert">
            {t("This reset link is invalid or expired. Request a new one below.", "رابط إعادة التعيين غير صالح أو منتهي الصلاحية. اطلب رابطًا جديدًا أدناه.")}
          </p>
        )}
        <form className="auth-form" onSubmit={submit}>
          {token ? (
            <label className="field-label">
              <span>{t("New password", "كلمة المرور الجديدة")}</span>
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
              <span>{t("Email address", "البريد الإلكتروني")}</span>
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
            {pending
              ? t("One moment…", "لحظة من فضلك…")
              : token
                ? t("Reset password", "إعادة تعيين كلمة المرور")
                : t("Send reset link", "إرسال رابط إعادة التعيين")}
          </button>
        </form>
        <p className="auth-switch">
          <Link href="/login">{t("Return to sign in", "العودة لتسجيل الدخول")}</Link>
        </p>
      </section>
    </main>
  );
}
