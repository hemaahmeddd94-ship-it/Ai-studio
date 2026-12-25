"use client";

import Link from "next/link";
import { BrandMark } from "@/components/BrandMark";
import {
  localized,
  PreferenceControls,
  useAppPreferences,
} from "@/components/AppPreferences";

type WorkspacePage = "approvals" | "audit" | "settings";

export function WorkspaceHeader({
  current,
}: {
  current: WorkspacePage;
}) {
  const { language } = useAppPreferences();
  const t = (english: string, arabic: string) =>
    localized(language, english, arabic);
  const navItems = [
    { href: "/", key: null, label: t("Workspace", "مساحة العمل") },
    {
      href: "/approvals",
      key: "approvals" as const,
      label: t("Approvals", "الموافقات"),
    },
    {
      href: "/audit",
      key: "audit" as const,
      label: t("Audit log", "سجل التدقيق"),
    },
    {
      href: "/settings",
      key: "settings" as const,
      label: t("Settings", "الإعدادات"),
    },
  ];

  return (
    <header className="settings-topbar">
      <Link className="brand" href="/" aria-label="AI Studio home">
        <BrandMark />
        <span>
          <strong>AI Studio</strong>
          <small>{t("APP BUILDER", "منشئ التطبيقات")}</small>
        </span>
      </Link>
      <nav aria-label={t("Workspace navigation", "التنقل في مساحة العمل")}>
        {navItems.map((item) =>
          item.key === current ? (
            <span aria-current="page" key={item.href}>
              {item.label}
            </span>
          ) : (
            <Link href={item.href} key={item.href}>
              {item.label}
            </Link>
          ),
        )}
      </nav>
      <PreferenceControls />
    </header>
  );
}
