"use client";

import { useEffect, useState } from "react";

type UsageData = {
  limit: number;
  requests: number;
  estimatedCostUsd: string;
  recent: Array<{
    id: string;
    status: string;
    model: string;
    estimatedCostUsd: string;
    createdAt: string;
  }>;
};

export function UsageOverview() {
  const [usage, setUsage] = useState<UsageData | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadUsage() {
      try {
        const response = await fetch("/api/usage", { cache: "no-store" });
        const body = (await response.json()) as UsageData & { error?: string };
        if (!response.ok || typeof body.requests !== "number") {
          throw new Error(body.error ?? "Usage data could not be loaded.");
        }
        if (!cancelled) {
          setUsage(body);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Usage data could not be loaded.",
          );
        }
      }
    }

    void loadUsage();
    return () => {
      cancelled = true;
    };
  }, []);

  if (error) {
    return <p className="form-error" role="alert">{error}</p>;
  }
  if (!usage) {
    return <p className="settings-intro" role="status">Loading monthly usage…</p>;
  }

  const percentage = Math.min(
    100,
    (usage.requests / usage.limit) * 100,
  );

  return (
    <div className="usage-overview">
      <div className="usage-metrics">
        <div>
          <span>AI requests this month</span>
          <strong>{usage.requests} <small>/ {usage.limit}</small></strong>
        </div>
        <div>
          <span>Estimated model cost</span>
          <strong>${Number(usage.estimatedCostUsd).toFixed(4)}</strong>
        </div>
      </div>
      <div
        aria-label={`${usage.requests} of ${usage.limit} monthly requests used`}
        className="usage-progress"
        role="img"
      >
        <span style={{ width: `${percentage}%` }} />
      </div>
      <p>
        Costs use your configured token rates and are estimates, not provider
        invoices.
      </p>
      {usage.recent.length > 0 && (
        <ul className="usage-history">
          {usage.recent.map((event) => (
            <li key={event.id}>
              <span className={`usage-status ${event.status}`}>
                {event.status === "completed" ? "Completed" : "Failed"}
              </span>
              <span className="usage-model">{event.model}</span>
              <strong>${Number(event.estimatedCostUsd).toFixed(4)}</strong>
              <time dateTime={event.createdAt}>
                {new Date(event.createdAt).toLocaleDateString()}
              </time>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
