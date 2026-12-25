"use client";

import { AuditLog } from "@/components/AuditLog";
import { WorkspaceHeader } from "@/components/WorkspaceHeader";
import { localized, useAppPreferences } from "@/components/AppPreferences";

export default function AuditPage() {
  const { language } = useAppPreferences();
  const t = (english: string, arabic: string) =>
    localized(language, english, arabic);

  return (
    <main className="settings-shell" id="main-content" tabIndex={-1}>
      <WorkspaceHeader current="audit" />
      <div className="settings-content">
        <div className="settings-title">
          <p className="eyebrow">{t("ACCOUNTABILITY", "المساءلة")}</p>
          <h1>{t("Action history", "سجل الإجراءات")}</h1>
          <p>
            {t(
              "Review agent proposals and the human decisions that approved or rejected them.",
              "راجع مقترحات الوكلاء وقرارات الأشخاص بالموافقة عليها أو رفضها.",
            )}
          </p>
        </div>
        <AuditLog />
      </div>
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
