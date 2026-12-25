"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";

type AuditEvent = {
  id: string;
  projectName: string;
  actionId: string | null;
  event: string;
  details: Record<string, string | number>;
  createdAt: string;
};

export function AuditLog() {
  const { data: session, isPending } = authClient.useSession();
  const userId = session?.user.id;
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [error, setError] = useState("");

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
    return <div className="demo-state" role="status">Checking your account…</div>;
  }
  if (!session) {
    return (
      <div className="settings-login">
        <h2>Sign in to view the audit log.</h2>
        <p>Only you can read the history of your private apps.</p>
        <Link className="button button-primary" href="/login">Sign in</Link>
      </div>
    );
  }

  return (
    <div className="audit-list">
      {error && <p className="form-error" role="alert">{error}</p>}
      {events.length === 0 ? (
        <div className="documents-empty">
          <span aria-hidden="true">◷</span>
          <p>No agent actions have been recorded.</p>
          <small>Every proposal and human decision appears here.</small>
        </div>
      ) : (
        events.map((event) => (
          <article className="audit-event" key={event.id}>
            <span
              className={`audit-event-dot${event.event === "action_rejected" ? " rejected" : ""}`}
            />
            <div className="audit-event-content">
              <strong>{labelForEvent(event.event)}</strong>
              <span>{event.projectName}</span>
              {event.details.recordId && (
                <small>Record ID: {String(event.details.recordId)}</small>
              )}
            </div>
            <time dateTime={event.createdAt}>
              {new Date(event.createdAt).toLocaleString()}
            </time>
          </article>
        ))
      )}
    </div>
  );
}

function labelForEvent(event: string) {
  switch (event) {
    case "action_proposed":
      return "A record was proposed for review";
    case "action_approved":
      return "A record proposal was approved";
    case "action_rejected":
      return "A record proposal was rejected";
    default:
      return "An app event was recorded";
  }
}
