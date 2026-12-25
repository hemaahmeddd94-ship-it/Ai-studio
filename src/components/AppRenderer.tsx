"use client";

import type { ComponentType, FormEvent } from "react";
import { Fragment } from "react";
import { useState } from "react";
import type { AppField, AppRecord, AppSpec } from "@/lib/app-spec";
import { localized, useAppPreferences } from "@/components/AppPreferences";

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
  const { language } = useAppPreferences();
  const t = (english: string, arabic: string) =>
    localized(language, english, arabic);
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
              {!readOnly && <th scope="col">{t("Actions", "الإجراءات")}</th>}
            </tr>
          </thead>
          <tbody>
            {records.map((record) => (
              <Fragment key={record.id}>
                <tr>
                  {spec.collection.fields.map((field) => (
                    <td key={field.key}>
                      {formatValue(field, record.data[field.key], language)}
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
                          {editingId === record.id
                            ? t("Cancel", "إلغاء")
                            : t("Edit", "تعديل")}
                        </button>
                        <button
                          className="document-remove"
                          disabled={saving}
                          onClick={() => {
                            if (!window.confirm(t(
                              "Delete this record permanently?",
                              "هل تريد حذف هذا السجل نهائيًا؟",
                            ))) {
                              return;
                            }
                            setError("");
                            void onDelete?.(record.id).catch((deleteError: unknown) => {
                              setError(
                                deleteError instanceof Error
                                  ? deleteError.message
                                  : t("The record could not be deleted.", "تعذر حذف السجل."),
                              );
                            });
                          }}
                          type="button"
                        >
                          {t("Delete", "حذف")}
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
                  {t("No records yet. Add the first one with the form.", "لا توجد سجلات بعد. أضف أول سجل باستخدام النموذج.")}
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
  const { language } = useAppPreferences();
  const t = (english: string, arabic: string) =>
    localized(language, english, arabic);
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
            {initialData
              ? t("EDIT YOUR RECORD", "تعديل سجلك")
              : t("ADD TO YOUR WORKSPACE", "إضافة إلى مساحة العمل")}
          </p>
          <h3>
            {initialData
              ? `${t("Edit", "تعديل")} ${spec.collection.singular.toLowerCase()}`
              : `${t("New", "جديد")} ${spec.collection.singular.toLowerCase()}`}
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
          {t("Cancel", "إلغاء")}
        </button>
      )}
      {readOnly ? (
        <a className="button button-dark form-submit" href="/login">
          {t("Sign in to add records", "سجّل الدخول لإضافة سجلات")} <span aria-hidden="true">↗</span>
        </a>
      ) : (
        <button
          className="button button-dark form-submit"
          disabled={saving}
          type="submit"
        >
          {saving
            ? initialData
              ? t("Updating…", "جارٍ التحديث…")
              : t("Saving…", "جارٍ الحفظ…")
            : initialData
              ? t("Update record", "تحديث السجل")
              : t("Save record", "حفظ السجل")}
          {!saving && <span aria-hidden="true">↗</span>}
        </button>
      )}
      <p className="form-footnote">
        {t(
          "Saved to your private workspace. Only your account can access this data.",
          "يُحفظ في مساحة عملك الخاصة. لا يمكن الوصول إلى هذه البيانات إلا من حسابك.",
        )}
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
  const { language } = useAppPreferences();
  const t = (english: string, arabic: string) =>
    localized(language, english, arabic);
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
          {t("Choose a status", "اختر الحالة")}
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
          {t("Choose yes or no", "اختر نعم أو لا")}
        </option>
        <option value="true">{t("Yes", "نعم")}</option>
        <option value="false">{t("No", "لا")}</option>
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

function formatValue(
  field: AppField,
  value: AppRecord[string],
  language: "en" | "ar",
) {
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
    return new Intl.NumberFormat(language).format(value);
  }

  if (field.type === "date" && typeof value === "string") {
    return new Intl.DateTimeFormat(language, {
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
  const { language } = useAppPreferences();
  const t = (english: string, arabic: string) =>
    localized(language, english, arabic);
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
          <p className="eyebrow">{t("YOUR AI ASSISTANT", "مساعدك الذكي")}</p>
          <h3>{projectId ? t("Ask your sources", "اسأل مصادرك") : t("Ready when you are", "أنا جاهز عندما تكون")}</h3>
        </div>
      </div>
      <p className="assistant-copy">
        {projectId
          ? t(
            "Answers can use your saved records and uploaded documents, with source citations.",
            "يمكن أن تستند الإجابات إلى سجلاتك ومستنداتك المرفوعة مع الاستشهاد بالمصادر.",
          )
          : spec.assistantInstructions}
      </p>
      {projectId ? (
        <>
          <form className="assistant-question-form" onSubmit={submitQuestion}>
            <label className="sr-only" htmlFor={`assistant-question-${projectId}`}>
              {t("Ask a question about your records or documents", "اسأل عن سجلاتك أو مستنداتك")}
            </label>
            <textarea
              id={`assistant-question-${projectId}`}
              maxLength={2000}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder={t("Ask about your records or documents…", "اسأل عن سجلاتك أو مستنداتك…")}
              value={question}
            />
            <button
              aria-label={t("Ask assistant", "اسأل المساعد")}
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
              {t("Searching your sources…", "جارٍ البحث في مصادرك…")}
            </p>
          )}
          {answer && (
            <div className="assistant-answer">
              <p>{answer.answer}</p>
              {(answer.citations.length > 0 ||
                answer.recordCitations.length > 0) && (
                <div className="citation-list" aria-label={t("Sources", "المصادر")}>
                  {answer.citations.map((citation) => (
                    <details
                      className="citation-item"
                      key={`${citation.documentId}-${citation.sourceNumber}`}
                    >
                      <summary>
                        <span>[{citation.sourceNumber}]</span>
                        {citation.filename}
                        <small>
                          {t("chars", "الأحرف")} {citation.start}–{citation.end}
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
                        {t("Saved record", "سجل محفوظ")} · {citation.label}
                      </summary>
                      <blockquote>{citation.excerpt}</blockquote>
                    </details>
                  ))}
                </div>
              )}
            </div>
          )}
          <p className="assistant-note">
            {t(
              "Responses use only retrieved data. Verify important details against the cited records or source documents.",
              "تستخدم الإجابات البيانات المسترجعة فقط. تحقق من التفاصيل المهمة بالرجوع إلى السجلات أو المستندات المستشهد بها.",
            )}
          </p>
        </>
      ) : (
        <>
          <div className="assistant-suggestion">
            <span className="assistant-suggestion-mark" aria-hidden="true">
              ↗
            </span>
            <p>{t("Which", "أي")} {spec.collection.plural} {t("should I look at first?", "ينبغي أن أراجع أولًا؟")}</p>
          </div>
          <div
            className="assistant-disabled"
            aria-label={t("Assistant chat not yet connected", "محادثة المساعد غير متصلة بعد")}
          >
            <span>{t("Ask about your data…", "اسأل عن بياناتك…")}</span>
            <button aria-label={t("Assistant chat is not yet available", "محادثة المساعد غير متاحة بعد")} disabled>
              ↑
            </button>
          </div>
          <p className="assistant-note">
            {t("The guest demo assistant is not connected.", "مساعد العرض التجريبي غير متصل.")}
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
  const { language } = useAppPreferences();
  const t = (english: string, arabic: string) =>
    localized(language, english, arabic);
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
    <section
      className="generated-app"
      aria-label={`${spec.title} ${t("application", "تطبيق")}`}
    >
      <div className="generated-topbar">
        <div className="generated-app-name">
          <span className="generated-app-mark" aria-hidden="true">
            ◈
          </span>
          <span>{spec.title}</span>
        </div>
        <div className="generated-topbar-meta">
          <span className="published-dot" />
          <span>{readOnly ? t("Guest preview", "معاينة الضيف") : t("Private workspace", "مساحة عمل خاصة")}</span>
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
          <div className="generated-avatars" aria-label={t("Your workspace", "مساحة عملك")}>
            <span>IA</span>
          </div>
        </div>

        <div className="stat-row">
          <div className="stat-card">
            <span className="stat-label">{t("Total", "الإجمالي")} {spec.collection.plural}</span>
            <strong>{records.length.toString().padStart(2, "0")}</strong>
            <span className="stat-caption">{t("saved records", "سجلات محفوظة")}</span>
          </div>
          <div className="stat-card">
            <span className="stat-label">{t("Needs attention", "تحتاج إلى متابعة")}</span>
            <strong>{riskCount.toString().padStart(2, "0")}</strong>
            <span className="stat-caption">{t("based on status", "حسب الحالة")}</span>
          </div>
          <div className="stat-card stat-card-accent">
            <span className="stat-label">{t("Live specification", "المواصفات الحالية")}</span>
            <strong>v{version.toString().padStart(2, "0")}</strong>
            <span className="stat-caption">{t("validated AppSpec", "مواصفات معتمدة")}</span>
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
