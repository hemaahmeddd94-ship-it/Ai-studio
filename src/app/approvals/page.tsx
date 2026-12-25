"use client";

import { ApprovalsInbox } from "@/components/ApprovalsInbox";
import { WorkspaceHeader } from "@/components/WorkspaceHeader";
import { localized, useAppPreferences } from "@/components/AppPreferences";

export default function ApprovalsPage() {
  const { language } = useAppPreferences();
  const t = (english: string, arabic: string) =>
    localized(language, english, arabic);

  return (
    <main className="settings-shell" id="main-content" tabIndex={-1}>
      <WorkspaceHeader current="approvals" />
      <div className="settings-content">
        <div className="settings-title">
          <p className="eyebrow">{t("HUMAN IN THE LOOP", "مراجعة بشرية")}</p>
          <h1>{t("Your approval inbox", "صندوق الموافقات")}</h1>
          <p>
            {t(
              "An external agent may propose changes. Nothing gets written until you approve it here.",
              "قد يقترح وكيل خارجي تغييرات. لن يُحفظ أي شيء حتى توافق عليه هنا.",
            )}
          </p>
        </div>
        <ApprovalsInbox />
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
