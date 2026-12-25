"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { localized, useAppPreferences } from "@/components/AppPreferences";

type DocumentItem = {
  id: string;
  filename: string;
  chunkCount: number;
  status: string;
  createdAt?: string;
  canRetry?: boolean;
};

export function ProjectDocuments({ projectId }: { projectId: string }) {
  const { language } = useAppPreferences();
  const inputRef = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<DocumentItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const t = (english: string, arabic: string) =>
    localized(language, english, arabic);

  useEffect(() => {
    let cancelled = false;

    async function loadDocuments() {
      try {
        const response = await fetch(
          `/api/projects/${projectId}/documents`,
          { cache: "no-store" },
        );
        const body = (await response.json()) as {
          documents?: DocumentItem[];
          error?: string;
        };
        if (!response.ok || !body.documents) {
          throw new Error(body.error ?? "Documents could not be loaded.");
        }
        if (!cancelled) {
          setItems(body.documents);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Documents could not be loaded.",
          );
        }
      }
    }

    void loadDocuments();
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    setError("");
    setMessage("");
    if (!file) {
      return;
    }
    if (file.size > 60_000) {
      setError(t("Choose a text file smaller than 60 KB.", "اختر ملفًا نصيًا أصغر من ٦٠ كيلوبايت."));
      return;
    }

    setBusy(true);
    try {
      const text = await file.text();
      const response = await fetch(
        `/api/projects/${projectId}/documents`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ filename: file.name, text }),
        },
      );
      const body = (await response.json()) as {
        document?: DocumentItem;
        error?: string;
      };
      if (body.document) {
        setItems((current) => [
          body.document!,
          ...current.filter((item) => item.id !== body.document!.id),
        ]);
      }
      if (!response.ok || !body.document) {
        throw new Error(body.error ?? t("The document could not be indexed.", "تعذرت فهرسة المستند."));
      }
      setMessage(language === "ar"
        ? `تمت فهرسة ${body.document.filename} في ${body.document.chunkCount} مقاطع مصدرية.`
        : `${body.document.filename} indexed in ${body.document.chunkCount} source passages.`);
    } catch (uploadError) {
      setError(
        uploadError instanceof Error
          ? uploadError.message
          : t("The document could not be indexed.", "تعذرت فهرسة المستند."),
      );
    } finally {
      setBusy(false);
    }
  }

  async function remove(documentId: string) {
    setError("");
    try {
      const response = await fetch(
        `/api/projects/${projectId}/documents/${documentId}`,
        { method: "DELETE" },
      );
      if (!response.ok) {
        const body = (await response.json()) as { error?: string };
        throw new Error(body.error ?? "The document could not be removed.");
      }
      setItems((current) => current.filter((item) => item.id !== documentId));
      setMessage(t("Document and its indexed passages removed.", "تمت إزالة المستند ومقاطعه المفهرسة."));
    } catch (removeError) {
      setError(
        removeError instanceof Error
          ? removeError.message
          : t("The document could not be removed.", "تعذرت إزالة المستند."),
      );
    }
  }

  async function retry(documentId: string) {
    setError("");
    setMessage("");
    setItems((current) =>
      current.map((item) =>
        item.id === documentId ? { ...item, status: "processing" } : item,
      ),
    );
    try {
      const response = await fetch(
        `/api/projects/${projectId}/documents/${documentId}/retry`,
        { method: "POST" },
      );
      const body = (await response.json()) as {
        document?: DocumentItem;
        error?: string;
      };
      if (body.document) {
        setItems((current) =>
          current.map((item) =>
            item.id === documentId ? body.document! : item,
          ),
        );
      }
      if (!response.ok || !body.document) {
        throw new Error(body.error ?? t("The document could not be re-indexed.", "تعذرت إعادة فهرسة المستند."));
      }
      setMessage(language === "ar"
        ? `تمت فهرسة ${body.document.filename} في ${body.document.chunkCount} مقاطع مصدرية.`
        : `${body.document.filename} indexed in ${body.document.chunkCount} source passages.`);
    } catch (retryError) {
      setItems((current) =>
        current.map((item) =>
          item.id === documentId && item.status === "processing"
            ? { ...item, status: "failed" }
            : item,
        ),
      );
      setError(
        retryError instanceof Error
          ? retryError.message
          : t("The document could not be re-indexed.", "تعذرت إعادة فهرسة المستند."),
      );
    }
  }

  return (
    <section className="documents-panel" aria-labelledby="documents-heading">
      <div className="documents-heading">
        <div>
          <p className="eyebrow">{t("PRIVATE KNOWLEDGE BASE", "قاعدة المعرفة الخاصة")}</p>
            <h2 id="documents-heading">{t("Give your assistant source material.", "زوّد مساعدك بالمصادر.")}</h2>
          <p>
              {t(
                "Add up to six plain-text or Markdown files. Answers cite the exact indexed passage they use.",
                "أضف حتى ستة ملفات نصية أو Markdown. تستشهد الإجابات بالمقطع المفهرس الذي استندت إليه.",
              )}
          </p>
        </div>
        <button
          className="button button-outline"
          disabled={busy || items.length >= 6}
          onClick={() => inputRef.current?.click()}
          type="button"
        >
          {busy ? t("Indexing…", "جارٍ الفهرسة…") : t("Add a document", "إضافة مستند")}
          {!busy && <span aria-hidden="true">+</span>}
        </button>
      </div>
      <input
        accept=".txt,.md,text/plain,text/markdown"
        className="sr-only"
        onChange={upload}
        ref={inputRef}
        type="file"
      />
      {items.length > 0 ? (
        <ul className="document-list">
          {items.map((item) => (
            <li className="document-item" key={item.id}>
              <span className="document-icon" aria-hidden="true">▤</span>
              <span className="document-name">
                <strong>{item.filename}</strong>
                <small>
                  {item.status === "ready"
                    ? `${item.chunkCount} ${t("cited passages", "مقاطع للاستشهاد")}`
                    : item.status === "processing"
                      ? t("Indexing", "جارٍ الفهرسة")
                      : item.canRetry === false
                        ? t("Indexing failed · remove and upload again", "فشلت الفهرسة · أزل الملف وأعد رفعه")
                        : t("Indexing failed · retry or remove", "فشلت الفهرسة · أعد المحاولة أو أزل الملف")}
                </small>
              </span>
              {item.status === "failed" && item.canRetry !== false && (
                <button
                  className="document-remove"
                  onClick={() => void retry(item.id)}
                  type="button"
                >
                  {t("Retry", "إعادة المحاولة")}
                </button>
              )}
              <button
                aria-label={`${t("Remove", "إزالة")} ${item.filename}`}
                className="document-remove"
                disabled={item.status === "processing"}
                onClick={() => void remove(item.id)}
                type="button"
              >
                {t("Remove", "إزالة")}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="documents-empty">
          <span aria-hidden="true">▧</span>
          <p>{t("No source documents yet.", "لا توجد مستندات مصدر بعد.")}</p>
          <small>{t("The assistant will clearly say when it has no evidence.", "سيخبرك المساعد بوضوح عندما لا تتوفر لديه أدلة.")}</small>
        </div>
      )}
      {message && <p className="document-message" role="status">{message}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
    </section>
  );
}
