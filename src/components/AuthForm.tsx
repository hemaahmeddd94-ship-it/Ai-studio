"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth-client";
import { BrandMark } from "@/components/BrandMark";
import {
  localized,
  PreferenceControls,
  useAppPreferences,
} from "@/components/AppPreferences";

export function AuthForm({ mode }: { mode: "sign-in" | "sign-up" }) {
  const { language } = useAppPreferences();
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
          setError(
            result.error.message ??
              t("Your account could not be created.", "تعذر إنشاء حسابك."),
          );
          return;
        }
        setSuccess(
          t(
            "Your account is ready. Check your email to verify it before signing in.",
            "حسابك جاهز. تحقق من بريدك الإلكتروني قبل تسجيل الدخول.",
          ),
        );
        return;
      } else {
        const result = await authClient.signIn.email({ email, password });
        if (result.error) {
          setError(
            result.error.message ??
              t("Those sign-in details were not accepted.", "بيانات تسجيل الدخول غير صحيحة."),
          );
          return;
        }
      }

      router.push("/");
      router.refresh();
    } catch (authError) {
      setError(
        authError instanceof Error
          ? authError.message
          : t("Authentication is temporarily unavailable.", "المصادقة غير متاحة مؤقتًا."),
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
        throw new Error(
          result.error.message ??
            t("A verification email could not be sent.", "تعذر إرسال رسالة التحقق."),
        );
      }
      setSuccess(
        t(
          "If that address needs verification, a new link has been sent.",
          "إذا كان هذا العنوان يحتاج إلى تحقق، فسيُرسل رابط جديد.",
        ),
      );
    } catch (authError) {
      setError(
        authError instanceof Error
          ? authError.message
          : t("A verification email could not be sent.", "تعذر إرسال رسالة التحقق."),
      );
    } finally {
      setPending(false);
    }
  }

  const isSignUp = mode === "sign-up";
  const t = (english: string, arabic: string) =>
    localized(language, english, arabic);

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
        <Link className="auth-back" href="/">
          <span aria-hidden="true">←</span> {t("Back to AI Studio", "العودة إلى AI Studio")}
        </Link>
        <span className="auth-spark" aria-hidden="true">✳</span>
        <p className="eyebrow">{isSignUp ? t("YOUR PRIVATE WORKSPACE", "مساحة عملك الخاصة") : t("WELCOME BACK", "مرحبًا بعودتك")}</p>
        <h1>{isSignUp ? t("Make room for better work.", "أفسح المجال لعمل أفضل.") : t("Pick up where you left off.", "تابع من حيث توقفت.")}</h1>
        <p className="auth-intro">
          {isSignUp
            ? t("Create an account to generate tools and save your app data privately.", "أنشئ حسابًا لبناء الأدوات وحفظ بيانات تطبيقاتك بأمان.")
            : t("Sign in to open your apps and saved records.", "سجّل الدخول لفتح تطبيقاتك وسجلاتك المحفوظة.")}
        </p>

        <form className="auth-form" onSubmit={submit}>
          {isSignUp && (
            <label className="field-label">
              <span>{t("Your name", "اسمك")}</span>
              <input
                autoComplete="name"
                className="field-input"
                maxLength={80}
                minLength={2}
                name="name"
                placeholder={t("Your name", "اسمك")}
                required
              />
            </label>
          )}
          <label className="field-label">
            <span>{t("Email address", "البريد الإلكتروني")}</span>
            <input
              autoComplete="email"
              className="field-input"
              maxLength={254}
              name="email"
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              required
              type="email"
            />
          </label>
          <label className="field-label">
            <span>{t("Password", "كلمة المرور")}</span>
            <input
              autoComplete={isSignUp ? "new-password" : "current-password"}
              className="field-input"
              minLength={8}
              name="password"
              placeholder={isSignUp ? t("At least 8 characters", "٨ أحرف على الأقل") : t("Your password", "كلمة المرور")}
              required
              type="password"
            />
          </label>
          {error && <p className="auth-error" role="alert">{error}</p>}
          {success && <p className="auth-success" role="status">{success}</p>}
          <button className="button button-primary auth-submit" disabled={pending}>
            {pending
              ? t("One moment…", "لحظة من فضلك…")
              : isSignUp
                ? t("Create my account", "إنشاء حسابي")
                : t("Sign in", "تسجيل الدخول")}
            {!pending && <span aria-hidden="true">↗</span>}
          </button>
        </form>
        {!isSignUp && (
          <div className="auth-extra-actions">
            <Link href="/forgot-password">{t("Forgot your password?", "هل نسيت كلمة المرور؟")}</Link>
            <button
              className="text-button"
              disabled={pending || !email}
              onClick={() => void resendVerification()}
              type="button"
            >
              {t("Resend verification email", "إعادة إرسال رسالة التحقق")}
            </button>
          </div>
        )}
        <p className="auth-switch">
          {isSignUp ? t("Already have an account?", "لديك حساب بالفعل؟") : t("New to AI Studio?", "جديد في AI Studio؟")}{" "}
          <Link href={isSignUp ? "/login" : "/signup"}>
            {isSignUp ? t("Sign in", "تسجيل الدخول") : t("Create an account", "إنشاء حساب")}
          </Link>
        </p>
        <p className="auth-privacy">
          {t(
            "Your apps and records are private to your account. No organizations, roles, or billing.",
            "تطبيقاتك وسجلاتك خاصة بحسابك. لا مؤسسات أو أدوار أو فواتير.",
          )}
        </p>
      </section>
      <footer className="auth-footer">
        {t("Built by", "أنشأه")}{" "}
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
