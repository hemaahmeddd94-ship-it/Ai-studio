"use client";

import Link from "next/link";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { localized, useAppPreferences } from "@/components/AppPreferences";

export function AccountSettings() {
  const { language } = useAppPreferences();
  const { data: session } = authClient.useSession();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const t = (english: string, arabic: string) =>
    localized(language, english, arabic);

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
      setMessage(t("A new verification link has been sent.", "تم إرسال رابط تحقق جديد."));
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : t("A verification email could not be sent.", "تعذر إرسال رسالة التحقق."),
      );
    } finally {
      setPending(false);
    }
  }

  async function requestDeletion() {
    if (
      !window.confirm(
        t(
          "Request permanent deletion of your account, apps, records, documents, tokens, and usage history?",
          "هل تريد طلب الحذف النهائي لحسابك وتطبيقاتك وسجلاتك ومستنداتك ورموزك وسجل الاستخدام؟",
        ),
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
      setMessage(t("Check your email to confirm permanent account and data deletion.", "تحقق من بريدك الإلكتروني لتأكيد الحذف النهائي للحساب والبيانات."));
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : t("The deletion request could not be sent.", "تعذر إرسال طلب الحذف."),
      );
    } finally {
      setPending(false);
    }
  }

  if (!session) {
    return (
      <section className="settings-card">
        <p>{t("Sign in to manage your account.", "سجّل الدخول لإدارة حسابك.")}</p>
        <Link className="button button-primary" href="/login">{t("Sign in", "تسجيل الدخول")}</Link>
      </section>
    );
  }

  return (
    <section className="settings-card account-settings" aria-labelledby="account-heading">
      <div className="settings-section-heading">
        <span className="settings-icon" aria-hidden="true">@</span>
        <div>
          <p className="eyebrow">{t("ACCOUNT SECURITY", "أمان الحساب")}</p>
          <h2 id="account-heading">{t("Email and account", "البريد الإلكتروني والحساب")}</h2>
        </div>
      </div>
      <p className="account-email" dir="ltr">{session.user.email}</p>
      <p>
        {t("Email status:", "حالة البريد الإلكتروني:")}{" "}
        <strong>{session.user.emailVerified ? t("Verified", "تم التحقق") : t("Not verified", "لم يتم التحقق")}</strong>
      </p>
      {!session.user.emailVerified && (
        <button
          className="button button-outline"
          disabled={pending}
          onClick={() => void resendVerification()}
          type="button"
        >
          {t("Resend verification email", "إعادة إرسال رسالة التحقق")}
        </button>
      )}
      <Link href="/forgot-password">{t("Reset password", "إعادة تعيين كلمة المرور")}</Link>
      <div>
        <h3>{t("Delete account and data", "حذف الحساب والبيانات")}</h3>
        <p>
          {t(
            "This permanently removes your apps, records, documents, MCP tokens, and usage history after you confirm the email request.",
            "سيؤدي ذلك نهائيًا إلى حذف تطبيقاتك وسجلاتك ومستنداتك ورموز MCP وسجل الاستخدام بعد تأكيد طلب البريد الإلكتروني.",
          )}
        </p>
        <button
          className="button button-outline"
          disabled={pending}
          onClick={() => void requestDeletion()}
          type="button"
        >
          {pending ? t("Please wait…", "يرجى الانتظار…") : t("Request account deletion", "طلب حذف الحساب")}
        </button>
      </div>
      {message && <p className="auth-success" role="status">{message}</p>}
      {error && <p className="auth-error" role="alert">{error}</p>}
    </section>
  );
}
