"use client";

import type { ComponentType, FormEvent } from "react";
import { Fragment } from "react";
import { useState } from "react";
import type { AppField, AppRecord, AppSpec } from "@/lib/app-spec";

export type SavedRecord = {
  id: string;
  data: AppRecord;
  createdAt: string;
};

type RendererProps = {
  spec: AppSpec;
  records: SavedRecord[];
  projectId?: string;
  version?: number;
  readOnly: boolean;
  saving: boolean;
  onSave: (data: AppRecord) => Promise<void>;
  onUpdate?: (recordId: string, data: AppRecord) => Promise<void>;
  onDelete?: (recordId: string) => Promise<void>;
  initialData?: AppRecord;
  onCancel?: () => void;
};

type AssistantResponse = {
  answer: string;
  citations: Array<{
    sourceNumber: number;
    documentId: string;
    filename: string;
    excerpt: string;
    start: number;
    end: number;
  }>;
  recordCitations: Array<{
    sourceNumber: number;
    recordId: string;
    label: string;
    excerpt: string;
  }>;
};

function RecordsTable({
  spec,
  records,
  readOnly,
  saving,
  onUpdate,
  onDelete,
}: RendererProps) {
  const [editingId, setEditingId] = useState("");
  const [error, setError] = useState("");

  return (
    <>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="records-table-wrap">
        <table className="records-table">
          <thead>
            <tr>
              {spec.collection.fields.map((field) => (
                <th key={field.key} scope="col">
                  {field.label}
                </th>
              ))}
              {!readOnly && <th scope="col">Actions</th>}
            </tr>
          </thead>
          <tbody>
            {records.map((record) => (
              <Fragment key={record.id}>
                <tr>
                  {spec.collection.fields.map((field) => (
                    <td key={field.key}>
                      {formatValue(field, record.data[field.key])}
                    </td>
                  ))}
                  {!readOnly && (
                    <td>
                      <div className="record-actions">
                        <button
                          className="document-remove"
                          disabled={saving}
                          onClick={() => {
                            setError("");
                            setEditingId(editingId === record.id ? "" : record.id);
                          }}
                          type="button"
                        >
                          {editingId === record.id ? "Cancel" : "Edit"}
                        </button>
                        <button
                          className="document-remove"
                          disabled={saving}
                          onClick={() => {
                            if (!window.confirm("Delete this record permanently?")) {
                              return;
                            }
                            setError("");
                            void onDelete?.(record.id).catch((deleteError: unknown) => {
                              setError(
                                deleteError instanceof Error
                                  ? deleteError.message
                                  : "The record could not be deleted.",
                              );
                            });
                          }}
                          type="button"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
                {editingId === record.id && (
                  <tr>
                    <td colSpan={spec.collection.fields.length + 1}>
                      <RecordForm
                        key={record.id}
                        spec={spec}
                        records={records}
                        readOnly={false}
                        saving={saving}
                        initialData={record.data}
                        onSave={async (data) => {
                          if (!onUpdate) {
                            throw new Error("Record editing is unavailable.");
                          }
                          await onUpdate(record.id, data);
                          setEditingId("");
                        }}
                        onCancel={() => setEditingId("")}
                      />
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
            {records.length === 0 && (
              <tr>
                <td
                  className="records-empty"
                  colSpan={spec.collection.fields.length + (readOnly ? 0 : 1)}
                >
                  No records yet. Add the first one with the form.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}

function RecordForm({
  spec,
  readOnly,
  saving,
  onSave,
  initialData,
  onCancel,
}: RendererProps) {
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = event.currentTarget;
    const formData = new FormData(form);
    const record: AppRecord = {};

    for (const field of spec.collection.fields) {
      const rawValue = String(formData.get(field.key) ?? "");
      if (!rawValue && !field.required) {
        record[field.key] = null;
      } else if (field.type === "number") {
        record[field.key] = Number(rawValue);
      } else if (field.type === "boolean") {
        record[field.key] = rawValue === "true";
      } else {
        record[field.key] = rawValue;
      }
    }

    try {
      await onSave(record);
      form.reset();
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "The record could not be saved.",
      );
    }
  }

  return (
    <form className="record-form" onSubmit={submit}>
      <div className="form-heading">
        <div>
          <p className="eyebrow">
            {initialData ? "EDIT YOUR RECORD" : "ADD TO YOUR WORKSPACE"}
          </p>
          <h3>
            {initialData
              ? `Edit ${spec.collection.singular.toLowerCase()}`
              : `New ${spec.collection.singular.toLowerCase()}`}
          </h3>
        </div>
        <span className="form-icon" aria-hidden="true">
          +
        </span>
      </div>
      <div className="form-fields">
        {spec.collection.fields.map((field) => (
          <label className="field-label" key={field.key}>
            <span>
              {field.label}
              {field.required && <span className="required-mark"> *</span>}
            </span>
            <FieldInput
              field={field}
              disabled={readOnly || saving}
              initialValue={initialData?.[field.key]}
            />
          </label>
        ))}
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {initialData && onCancel && (
        <button
          className="button button-outline form-submit"
          disabled={saving}
          onClick={onCancel}
          type="button"
        >
          Cancel
        </button>
      )}
      {readOnly ? (
        <a className="button button-dark form-submit" href="/login">
          Sign in to add records <span aria-hidden="true">↗</span>
        </a>
      ) : (
        <button
          className="button button-dark form-submit"
          disabled={saving}
          type="submit"
        >
          {saving
            ? initialData
              ? "Updating…"
              : "Saving…"
            : initialData
              ? "Update record"
              : "Save record"}
          {!saving && <span aria-hidden="true">↗</span>}
        </button>
      )}
      <p className="form-footnote">
        Saved to your private workspace. Only your account can access this data.
      </p>
    </form>
  );
}

function FieldInput({
  field,
  disabled,
  initialValue,
}: {
  field: AppField;
  disabled: boolean;
  initialValue?: AppRecord[string];
}) {
  const inputId = `record-${field.key}`;
  const defaultValue =
    initialValue === null || initialValue === undefined
      ? ""
      : String(initialValue);

  if (field.type === "status") {
    return (
      <select
        className="field-input"
        disabled={disabled}
        id={inputId}
        name={field.key}
        required={field.required}
        defaultValue={defaultValue}
      >
        <option value="" disabled>
          Choose a status
        </option>
        {field.options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    );
  }

  if (field.type === "boolean") {
    return (
      <select
        className="field-input"
        disabled={disabled}
        id={inputId}
        name={field.key}
        required={field.required}
        defaultValue={defaultValue}
      >
        <option value="" disabled>
          Choose yes or no
        </option>
        <option value="true">Yes</option>
        <option value="false">No</option>
      </select>
    );
  }

  return (
    <input
      className="field-input"
      disabled={disabled}
      id={inputId}
      name={field.key}
      required={field.required}
      defaultValue={defaultValue}
      type={
        field.type === "number"
          ? "number"
          : field.type === "date"
            ? "date"
            : "text"
      }
      step={field.type === "number" ? "any" : undefined}
    />
  );
}

function formatValue(field: AppField, value: AppRecord[string]) {
  if (value === null || value === undefined || value === "") {
    return <span className="muted-value">—</span>;
  }

  if (field.type === "status") {
    const variant =
      String(value).toLowerCase().includes("risk")
        ? "risk"
        : String(value).toLowerCase().includes("attention")
          ? "attention"
          : "positive";
    return <span className={`status-pill status-${variant}`}>{String(value)}</span>;
  }

  if (field.type === "number" && typeof value === "number") {
    return new Intl.NumberFormat("en").format(value);
  }

  if (field.type === "date" && typeof value === "string") {
    return new Intl.DateTimeFormat("en", {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date(`${value}T00:00:00Z`));
  }

  return String(value);
}

function AssistantPanel({
  spec,
  projectId,
  readOnly,
}: RendererProps) {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<AssistantResponse | null>(null);
  const [error, setError] = useState("");
  const [asking, setAsking] = useState(false);

  async function submitQuestion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!projectId || readOnly) {
      return;
    }

    setAsking(true);
    setError("");
    setAnswer(null);
    try {
      const response = await fetch(`/api/projects/${projectId}/assistant`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          question,
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        }),
      });
      const body = (await response.json()) as
        | AssistantResponse
        | { error?: string };
      if (!response.ok || !("answer" in body)) {
        throw new Error("error" in body ? body.error : undefined);
      }
      setAnswer(body);
      setQuestion("");
    } catch (askError) {
      setError(
        askError instanceof Error && askError.message
          ? askError.message
          : "The assistant could not answer this question.",
      );
    } finally {
      setAsking(false);
    }
  }

  return (
    <aside className="assistant-card" aria-label="Assistant">
      <div className="assistant-heading">
        <span className="assistant-spark" aria-hidden="true">
          ✳
        </span>
        <div>
          <p className="eyebrow">YOUR AI ASSISTANT</p>
          <h3>{projectId ? "Ask your sources" : "Ready when you are"}</h3>
        </div>
      </div>
      <p className="assistant-copy">
        {projectId
          ? "Answers can use your saved records and uploaded documents, with source citations."
          : spec.assistantInstructions}
      </p>
      {projectId ? (
        <>
          <form className="assistant-question-form" onSubmit={submitQuestion}>
            <label className="sr-only" htmlFor={`assistant-question-${projectId}`}>
              Ask a question about your records or documents
            </label>
            <textarea
              id={`assistant-question-${projectId}`}
              maxLength={2000}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder="Ask about your records or documents…"
              value={question}
            />
            <button
              aria-label="Ask assistant"
              className="assistant-send"
              disabled={asking || question.trim().length < 4}
              type="submit"
            >
              {asking ? <span className="loading-spinner" /> : "↑"}
            </button>
          </form>
          {error && (
            <p className="assistant-error" role="alert">
              {error}
            </p>
          )}
          {asking && (
            <p className="assistant-note" role="status">
              Searching your sources…
            </p>
          )}
          {answer && (
            <div className="assistant-answer">
              <p>{answer.answer}</p>
              {(answer.citations.length > 0 ||
                answer.recordCitations.length > 0) && (
                <div className="citation-list" aria-label="Sources">
                  {answer.citations.map((citation) => (
                    <details
                      className="citation-item"
                      key={`${citation.documentId}-${citation.sourceNumber}`}
                    >
                      <summary>
                        <span>[{citation.sourceNumber}]</span>
                        {citation.filename}
                        <small>
                          chars {citation.start}–{citation.end}
                        </small>
                      </summary>
                      <blockquote>{citation.excerpt}</blockquote>
                    </details>
                  ))}
                  {answer.recordCitations.map((citation) => (
                    <details
                      className="citation-item"
                      key={`${citation.recordId}-${citation.sourceNumber}`}
                    >
                      <summary>
                        <span>[{citation.sourceNumber}]</span>
                        Saved record · {citation.label}
                      </summary>
                      <blockquote>{citation.excerpt}</blockquote>
                    </details>
                  ))}
                </div>
              )}
            </div>
          )}
          <p className="assistant-note">
            Responses use only retrieved data. Verify important details against
            the cited records or source documents.
          </p>
        </>
      ) : (
        <>
          <div className="assistant-suggestion">
            <span className="assistant-suggestion-mark" aria-hidden="true">
              ↗
            </span>
            <p>Which {spec.collection.plural} should I look at first?</p>
          </div>
          <div
            className="assistant-disabled"
            aria-label="Assistant chat not yet connected"
          >
            <span>Ask about your data…</span>
            <button aria-label="Assistant chat is not yet available" disabled>
              ↑
            </button>
          </div>
          <p className="assistant-note">
            The guest demo assistant is not connected.
          </p>
        </>
      )}
    </aside>
  );
}

const componentRegistry: Record<
  AppSpec["components"][number],
  ComponentType<RendererProps>
> = {
  "records-table": RecordsTable,
  "record-form": RecordForm,
};

export function AppRenderer({
  spec,
  records,
  projectId,
  version = 1,
  readOnly,
  saving,
  onSave,
  onUpdate,
  onDelete,
}: RendererProps) {
  const statusField = spec.collection.fields.find(
    (field) => field.type === "status",
  );
  const riskCount = statusField
    ? records.filter((record) =>
      ["risk", "attention"].some((keyword) =>
        String(record.data[statusField.key] ?? "")
          .toLowerCase()
          .includes(keyword),
      ),
      ).length
    : 0;

  return (
    <section className="generated-app" aria-label={`${spec.title} application`}>
      <div className="generated-topbar">
        <div className="generated-app-name">
          <span className="generated-app-mark" aria-hidden="true">
            ◈
          </span>
          <span>{spec.title}</span>
        </div>
        <div className="generated-topbar-meta">
          <span className="published-dot" />
          <span>{readOnly ? "Guest preview" : "Private workspace"}</span>
          <span className="version-pill">v{version}</span>
        </div>
      </div>

      <div className="generated-content">
        <div className="generated-heading">
          <div>
            <p className="eyebrow">{spec.collection.plural.toUpperCase()}</p>
            <h2>{spec.title}</h2>
            <p className="generated-description">{spec.description}</p>
          </div>
          <div className="generated-avatars" aria-label="Your workspace">
            <span>IA</span>
          </div>
        </div>

        <div className="stat-row">
          <div className="stat-card">
            <span className="stat-label">Total {spec.collection.plural}</span>
            <strong>{records.length.toString().padStart(2, "0")}</strong>
            <span className="stat-caption">saved records</span>
          </div>
          <div className="stat-card">
            <span className="stat-label">Needs attention</span>
            <strong>{riskCount.toString().padStart(2, "0")}</strong>
            <span className="stat-caption">based on status</span>
          </div>
          <div className="stat-card stat-card-accent">
            <span className="stat-label">Live specification</span>
            <strong>v{version.toString().padStart(2, "0")}</strong>
            <span className="stat-caption">validated AppSpec</span>
          </div>
        </div>

        <div className="generated-layout">
          <div className="generated-data">
            {spec.components.map((component) => {
              const Renderer = componentRegistry[component];
              return (
                <div className="registry-component" key={component}>
                  <Renderer
                    spec={spec}
                    records={records}
                    readOnly={readOnly}
                    saving={saving}
                    onSave={onSave}
                    onUpdate={onUpdate}
                    onDelete={onDelete}
                  />
                </div>
              );
            })}
          </div>
          <AssistantPanel
            spec={spec}
            records={records}
            projectId={projectId}
            readOnly={readOnly}
            saving={saving}
            onSave={onSave}
          />
        </div>
      </div>
    </section>
  );
}
