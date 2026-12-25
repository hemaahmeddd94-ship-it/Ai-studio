"use client";

import Link from "next/link";
import { BrandMark } from "@/components/BrandMark";
import {
  localized,
  PreferenceControls,
  useAppPreferences,
} from "@/components/AppPreferences";

export default function AboutPage() {
  const { language } = useAppPreferences();
  const t = (english: string, arabic: string) =>
    localized(language, english, arabic);

  return (
    <main className="about-shell" id="main-content" tabIndex={-1}>
      <header className="page-brand-row">
        <Link className="brand" href="/" aria-label="AI Studio home">
          <BrandMark />
          <span>
            <strong>AI Studio</strong>
            <small>{t("APP BUILDER", "منشئ التطبيقات")}</small>
          </span>
        </Link>
        <PreferenceControls />
      </header>
      <article className="about-card">
        <p className="eyebrow">{t("ABOUT THE PROJECT", "عن المشروع")}</p>
        <h1>{t("Useful tools should be easier to make—and safer to trust.", "يجب أن يكون صنع الأدوات المفيدة أسهل وأكثر أمانًا.")}</h1>
        <p>
          {t(
            "AI Studio turns a plain-language request into a validated, versioned internal app. Its interface is rendered from a typed specification and an allowlisted component registry, never from model-generated code or SQL.",
            "يحوّل AI Studio طلبًا بلغة بسيطة إلى تطبيق داخلي موثوق ذي إصدارات. تُعرض واجهته من مواصفات محددة ومكونات مسموح بها، لا من تعليمات برمجية أو SQL مولدة.",
          )}
        </p>
        <p>
          {t("Built by", "أنشأه")}{" "}
          <strong>Ibrahim Ahmed Ibrahim Eissa</strong>{" "}
          {t("as an independent portfolio project.", "كمشروع مستقل ضمن معرض الأعمال.")}
        </p>
        <div className="about-links">
          <a href="https://github.com/IbrahimAhmed94i" rel="noreferrer" target="_blank">
            GitHub <span aria-hidden="true">↗</span>
          </a>
          <a
            href="https://www.linkedin.com/in/ibrahim-ahmed-a277a337b"
            rel="noreferrer"
            target="_blank"
          >
            LinkedIn <span aria-hidden="true">↗</span>
          </a>
        </div>
      </article>
    </main>
  );
}
