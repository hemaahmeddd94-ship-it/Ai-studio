"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth-client";
import { localized, useAppPreferences } from "@/components/AppPreferences";

type TokenSummary = {
  id: string;
  name: string;
  createdAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
};

export function McpTokenManager() {
  const { language } = useAppPreferences();
  const { data: session, isPending } = authClient.useSession();
  const userId = session?.user.id;
  const [tokens, setTokens] = useState<TokenSummary[]>([]);
  const [name, setName] = useState("");
  const [revealedToken, setRevealedToken] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const t = useCallback(
    (english: string, arabic: string) =>
      localized(language, english, arabic),
    [language],
  );

  useEffect(() => {
    if (!userId) {
      return;
    }
    let cancelled = false;

    async function loadTokens() {
      try {
        const response = await fetch("/api/mcp-tokens", {
          cache: "no-store",
        });
        const body = (await response.json()) as {
          tokens?: TokenSummary[];
          error?: string;
        };
        if (!response.ok || !body.tokens) {
          throw new Error(body.error ?? t("MCP tokens could not be loaded.", "تعذر تحميل رموز MCP."));
        }
        if (!cancelled) {
          setTokens(body.tokens);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : t("MCP tokens could not be loaded.", "تعذر تحميل رموز MCP."),
          );
        }
      }
    }

    void loadTokens();
    return () => {
      cancelled = true;
    };
  }, [t, userId]);

  useEffect(
    () => () => {
      if (resetTimer.current) {
        clearTimeout(resetTimer.current);
      }
    },
    [],
  );

  async function createToken(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    setMessage("");
    setRevealedToken("");
    try {
      const response = await fetch("/api/mcp-tokens", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const body = (await response.json()) as TokenSummary & {
        token?: string;
        error?: string;
      };
      if (!response.ok || !body.token) {
        throw new Error(body.error ?? t("An MCP token could not be created.", "تعذر إنشاء رمز MCP."));
      }
      const { token, ...summary } = body;
      setTokens((current) => [summary, ...current]);
      setRevealedToken(token);
      setName("");
      setMessage(t("Copy this token now. It will not be shown again.", "انسخ هذا الرمز الآن. لن يظهر مرة أخرى."));
    } catch (createError) {
      setError(
        createError instanceof Error
          ? createError.message
          : t("An MCP token could not be created.", "تعذر إنشاء رمز MCP."),
      );
    } finally {
      setPending(false);
    }
  }

  async function revokeToken(tokenId: string) {
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/mcp-tokens/${tokenId}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        const body = (await response.json()) as { error?: string };
        throw new Error(body.error ?? t("This token could not be revoked.", "تعذر إلغاء هذا الرمز."));
      }
      const revokedAt = new Date().toISOString();
      setTokens((current) =>
        current.map((token) =>
          token.id === tokenId ? { ...token, revokedAt } : token,
        ),
      );
      setMessage(t("MCP token revoked.", "تم إلغاء رمز MCP."));
    } catch (revokeError) {
      setError(
        revokeError instanceof Error
          ? revokeError.message
          : t("This token could not be revoked.", "تعذر إلغاء هذا الرمز."),
      );
    }
  }

  async function copyToken() {
    try {
      await navigator.clipboard.writeText(revealedToken);
      setMessage(t("Token copied. Keep it private; anyone with it can access your apps.", "تم نسخ الرمز. احتفظ به سرًا؛ فكل من يملكه يستطيع الوصول إلى تطبيقاتك."));
      if (resetTimer.current) {
        clearTimeout(resetTimer.current);
      }
      resetTimer.current = setTimeout(() => setRevealedToken(""), 60_000);
    } catch {
      setMessage(
        t(
          "Clipboard access is unavailable. Copy the token from the field before leaving this page.",
          "النسخ إلى الحافظة غير متاح. انسخ الرمز من الحقل قبل مغادرة الصفحة.",
        ),
      );
    }
  }

  if (isPending) {
    return <div className="demo-state" role="status">{t("Checking your account…", "جارٍ التحقق من حسابك…")}</div>;
  }
  if (!session) {
    return (
      <div className="settings-login">
        <h2>{t("Sign in to manage MCP access.", "سجّل الدخول لإدارة وصول MCP.")}</h2>
        <p>{t("Tokens are private credentials for your own apps and records.", "الرموز بيانات اعتماد خاصة بتطبيقاتك وسجلاتك.")}</p>
        <Link className="button button-primary" href="/login">{t("Sign in", "تسجيل الدخول")}</Link>
      </div>
    );
  }

  return (
    <div className="settings-grid">
      <section className="settings-card">
        <div className="settings-section-heading">
          <span className="settings-icon" aria-hidden="true">⌘</span>
          <div>
            <p className="eyebrow">{t("MODEL CONTEXT PROTOCOL", "بروتوكول سياق النموذج")}</p>
            <h2>{t("Connect your private workspace.", "اربط مساحة عملك الخاصة.")}</h2>
          </div>
        </div>
        <p className="settings-intro">
          {t(
            "MCP clients can read your app specifications and records and suggest new records. Suggested writes stay pending until you approve them in AI Studio.",
            "يمكن لعملاء MCP قراءة مواصفات تطبيقاتك وسجلاتك واقتراح سجلات جديدة. تبقى الكتابات المقترحة معلقة حتى توافق عليها في AI Studio.",
          )}
        </p>
        <div className="settings-scope">
          <strong>{t("This token can", "يمكن لهذا الرمز")}</strong>
          <ul>
            <li>{t("List apps in your account and read their validated AppSpecs.", "عرض تطبيقات حسابك وقراءة مواصفاتها المعتمدة.")}</li>
            <li>{t("Read your saved records and pending approvals.", "قراءة سجلاتك المحفوظة والموافقات المعلقة.")}</li>
            <li>{t("Propose a validated record that requires human approval.", "اقتراح سجل معتمد يتطلب موافقة بشرية.")}</li>
          </ul>
          <span>{t("It cannot directly create, update, or delete records.", "لا يمكنه إنشاء السجلات أو تحديثها أو حذفها مباشرة.")}</span>
        </div>

        <form className="token-create-form" onSubmit={createToken}>
          <label className="field-label" htmlFor="token-name">{t("Token name", "اسم الرمز")}</label>
          <div className="token-create-row">
            <input
              className="field-input"
              id="token-name"
              maxLength={48}
              minLength={2}
              onChange={(event) => setName(event.target.value)}
              placeholder={t("Claude Desktop", "عميل MCP")}
              required
              value={name}
            />
            <button
              className="button button-primary"
              disabled={pending || name.trim().length < 2}
            >
              {pending ? t("Creating…", "جارٍ الإنشاء…") : t("Create token", "إنشاء رمز")}
            </button>
          </div>
        </form>

        {revealedToken && (
          <div className="token-reveal">
            <label className="field-label" htmlFor="new-token">
              {t("One-time token · copy it now", "رمز لمرة واحدة · انسخه الآن")}
            </label>
            <div className="token-create-row">
              <input
                className="field-input token-value"
                id="new-token"
                onChange={(event) => setRevealedToken(event.target.value)}
                spellCheck={false}
                value={revealedToken}
              />
              <button
                className="button button-outline"
                onClick={() => void copyToken()}
                type="button"
              >
                {t("Copy token", "نسخ الرمز")}
              </button>
            </div>
            <pre>
{`{
  "mcpServers": {
    "ai-studio": {
      "url": "https://YOUR-DOMAIN/api/mcp",
      "headers": {
        "Authorization": "Bearer ${revealedToken}"
      }
    }
  }
}`}
            </pre>
          </div>
        )}
        {error && <p className="form-error" role="alert">{error}</p>}
        {message && <p className="document-message" role="status">{message}</p>}
      </section>

      <section className="settings-card">
        <div className="settings-section-heading">
          <span className="settings-icon" aria-hidden="true">◉</span>
          <div>
            <p className="eyebrow">{t("CREDENTIALS", "بيانات الاعتماد")}</p>
            <h2>{t("Your MCP tokens.", "رموز MCP الخاصة بك.")}</h2>
          </div>
        </div>
        <p className="settings-intro">
          {t(
            "Tokens are shown once, stored as a one-way hash, and can be revoked at any time. You can create up to five.",
            "تظهر الرموز مرة واحدة وتُخزن كقيمة أحادية الاتجاه ويمكن إلغاؤها في أي وقت. يمكنك إنشاء خمسة كحد أقصى.",
          )}
        </p>
        {tokens.length === 0 ? (
          <div className="documents-empty">
            <span aria-hidden="true">⌘</span>
            <p>{t("No MCP tokens yet.", "لا توجد رموز MCP بعد.")}</p>
            <small>{t("Create a scoped credential for an MCP client.", "أنشئ بيانات اعتماد محددة النطاق لعميل MCP.")}</small>
          </div>
        ) : (
          <ul className="token-list">
            {tokens.map((token) => (
              <li className="token-item" key={token.id}>
                <span className={`token-status${token.revokedAt ? " revoked" : ""}`} />
                <span className="token-details">
                  <strong>{token.name}</strong>
                  <small>
                    {token.revokedAt
                      ? `${t("Revoked", "أُلغي")} ${new Date(token.revokedAt).toLocaleDateString(language === "ar" ? "ar" : "en")}`
                      : token.lastUsedAt
                        ? `${t("Last used", "آخر استخدام")} ${new Date(token.lastUsedAt).toLocaleDateString(language === "ar" ? "ar" : "en")}`
                        : `${t("Created", "تاريخ الإنشاء")} ${new Date(token.createdAt).toLocaleDateString(language === "ar" ? "ar" : "en")}`}
                  </small>
                </span>
                {!token.revokedAt && (
                  <button
                    className="document-remove"
                    onClick={() => void revokeToken(token.id)}
                    type="button"
                  >
                    {t("Revoke", "إلغاء")}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
