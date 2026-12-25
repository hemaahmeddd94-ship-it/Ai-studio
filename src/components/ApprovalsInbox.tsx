"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";

type PendingAction = {
  id: string;
  projectId: string;
  projectName: string;
  kind: string;
  payload: Record<string, string | number | boolean | null>;
  status: string;
  createdAt: string;
};

export function ApprovalsInbox() {
  const { data: session, isPending } = authClient.useSession();
  const userId = session?.user.id;
  const [actions, setActions] = useState<PendingAction[]>([]);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!userId) {
      return;
    }
    let cancelled = false;

    async function loadActions() {
      try {
        const response = await fetch("/api/approvals", { cache: "no-store" });
        const body = (await response.json()) as {
          actions?: PendingAction[];
          error?: string;
        };
        if (!response.ok || !body.actions) {
          throw new Error(body.error ?? "Approvals could not be loaded.");
        }
        if (!cancelled) {
          setActions(body.actions);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Approvals could not be loaded.",
          );
        }
      }
    }

    void loadActions();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  async function decide(actionId: string, decision: "approve" | "reject") {
    setBusyId(actionId);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/approvals/${actionId}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ decision }),
      });
      const body = (await response.json()) as {
        status?: string;
        error?: string;
      };
      if (!response.ok) {
        throw new Error(body.error ?? "This action could not be resolved.");
      }
      setActions((current) =>
        current.filter((action) => action.id !== actionId),
      );
      setMessage(
        decision === "approve"
          ? "Approved record saved to its app."
          : "The proposed action was rejected.",
      );
    } catch (decisionError) {
      setError(
        decisionError instanceof Error
          ? decisionError.message
          : "This action could not be resolved.",
      );
    } finally {
      setBusyId("");
    }
  }

  if (isPending) {
    return <div className="demo-state" role="status">Checking your account…</div>;
  }
  if (!session) {
    return (
      <div className="settings-login">
        <h2>Sign in to review actions.</h2>
        <p>Only you can approve changes to your private apps.</p>
        <Link className="button button-primary" href="/login">Sign in</Link>
      </div>
    );
  }

  return (
    <div className="approvals-list">
      {error && <p className="form-error" role="alert">{error}</p>}
      {message && <p className="document-message" role="status">{message}</p>}
      {actions.length === 0 ? (
        <div className="documents-empty approvals-empty">
          <span aria-hidden="true">✓</span>
          <p>Nothing is waiting for your approval.</p>
          <small>
            MCP clients can suggest record changes; they are never saved
            without your approval.
          </small>
        </div>
      ) : (
        actions.map((action) => (
          <article className="approval-card" key={action.id}>
            <div className="approval-header">
              <span className="approval-status">
                <span /> Needs your review
              </span>
              <time dateTime={action.createdAt}>
                {new Date(action.createdAt).toLocaleString()}
              </time>
            </div>
            <div className="approval-copy">
              <span className="eyebrow">
                {action.projectName.toUpperCase()}
              </span>
              <h2>Add a record to {action.projectName}?</h2>
              <p>
                An MCP-connected assistant proposed this change. Review every
                value before deciding.
              </p>
            </div>
            <dl className="approval-data">
              {Object.entries(action.payload).map(([key, value]) => (
                <div key={key}>
                  <dt>{key.replaceAll("_", " ")}</dt>
                  <dd>{value === null ? "—" : String(value)}</dd>
                </div>
              ))}
            </dl>
            <div className="approval-actions">
              <button
                className="button button-outline"
                disabled={busyId === action.id}
                onClick={() => void decide(action.id, "reject")}
                type="button"
              >
                Reject
              </button>
              <button
                className="button button-primary"
                disabled={busyId === action.id}
                onClick={() => void decide(action.id, "approve")}
                type="button"
              >
                {busyId === action.id ? "Saving…" : "Approve & save record"}
              </button>
            </div>
          </article>
        ))
      )}
    </div>
  );
}
