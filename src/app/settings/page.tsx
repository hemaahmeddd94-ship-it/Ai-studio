"use client";

import { McpTokenManager } from "@/components/McpTokenManager";
import { UsageOverview } from "@/components/UsageOverview";
import { AccountSettings } from "@/components/AccountSettings";
import { WorkspaceHeader } from "@/components/WorkspaceHeader";
import { localized, useAppPreferences } from "@/components/AppPreferences";

export default function SettingsPage() {
  const { language } = useAppPreferences();
  const t = (english: string, arabic: string) =>
    localized(language, english, arabic);

  return (
    <main className="settings-shell" id="main-content" tabIndex={-1}>
      <WorkspaceHeader current="settings" />
      <div className="settings-content">
        <div className="settings-title">
          <p className="eyebrow">{t("PERSONAL WORKSPACE", "مساحة العمل الشخصية")}</p>
          <h1>{t("Settings & connections", "الإعدادات والاتصالات")}</h1>
          <p>{t("Manage the tools allowed to connect to your private AI Studio apps.", "أدِر الأدوات المسموح لها بالاتصال بتطبيقات AI Studio الخاصة بك.")}</p>
        </div>
        <section className="settings-card">
          <div className="settings-section-heading">
            <span className="settings-icon" aria-hidden="true">$</span>
            <div>
              <p className="eyebrow">{t("QUOTAS & ESTIMATES", "الحصص والتقديرات")}</p>
              <h2>{t("Monthly AI usage", "استخدام الذكاء الاصطناعي شهريًا")}</h2>
            </div>
          </div>
          <UsageOverview />
        </section>
        <AccountSettings />
        <McpTokenManager />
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
