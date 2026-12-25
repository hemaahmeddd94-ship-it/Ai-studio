"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { localized, useAppPreferences } from "@/components/AppPreferences";

type AuditEvent = {
  id: string;
  projectName: string;
  actionId: string | null;
  event: string;
  details: Record<string, string | number>;
  createdAt: string;
};

export function AuditLog() {
  const { language } = useAppPreferences();
  const { data: session, isPending } = authClient.useSession();
  const userId = session?.user.id;
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [error, setError] = useState("");
  const t = (english: string, arabic: string) =>
    localized(language, english, arabic);

  useEffect(() => {
    if (!userId) {
      return;
    }
    let cancelled = false;

    async function loadAudit() {
      try {
        const response = await fetch("/api/audit", { cache: "no-store" });
        const body = (await response.json()) as {
          events?: AuditEvent[];
          error?: string;
        };
        if (!response.ok || !body.events) {
          throw new Error(body.error ?? "The audit log could not be loaded.");
        }
        if (!cancelled) {
          setEvents(body.events);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "The audit log could not be loaded.",
          );
        }
      }
    }

    void loadAudit();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  if (isPending) {
    return <div className="demo-state" role="status">{t("Checking your account…", "جارٍ التحقق من حسابك…")}</div>;
  }
  if (!session) {
    return (
      <div className="settings-login">
        <h2>{t("Sign in to view the audit log.", "سجّل الدخول لعرض سجل التدقيق.")}</h2>
        <p>{t("Only you can read the history of your private apps.", "يمكنك وحدك الاطلاع على سجل تطبيقاتك الخاصة.")}</p>
        <Link className="button button-primary" href="/login">{t("Sign in", "تسجيل الدخول")}</Link>
      </div>
    );
  }

  return (
    <div className="audit-list">
      {error && <p className="form-error" role="alert">{error}</p>}
      {events.length === 0 ? (
        <div className="documents-empty">
          <span aria-hidden="true">◷</span>
          <p>{t("No agent actions have been recorded.", "لم تُسجّل أي إجراءات للوكلاء.")}</p>
          <small>{t("Every proposal and human decision appears here.", "يظهر هنا كل اقتراح وقرار بشري.")}</small>
        </div>
      ) : (
        events.map((event) => (
          <article className="audit-event" key={event.id}>
            <span
              className={`audit-event-dot${event.event === "action_rejected" ? " rejected" : ""}`}
            />
            <div className="audit-event-content">
              <strong>{labelForEvent(event.event, language)}</strong>
              <span>{event.projectName}</span>
              {event.details.recordId && (
                <small>Record ID: {String(event.details.recordId)}</small>
              )}
            </div>
            <time dateTime={event.createdAt}>
              {new Date(event.createdAt).toLocaleString(
                language === "ar" ? "ar" : "en",
              )}
            </time>
          </article>
        ))
      )}
    </div>
  );
}

function labelForEvent(event: string, language: "en" | "ar") {
  switch (event) {
    case "action_proposed":
      return localized(language, "A record was proposed for review", "تم اقتراح سجل للمراجعة");
    case "action_approved":
      return localized(language, "A record proposal was approved", "تمت الموافقة على اقتراح سجل");
    case "action_rejected":
      return localized(language, "A record proposal was rejected", "تم رفض اقتراح سجل");
    default:
      return localized(language, "An app event was recorded", "تم تسجيل حدث في التطبيق");
  }
}
