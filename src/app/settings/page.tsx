import Link from "next/link";
import { McpTokenManager } from "@/components/McpTokenManager";
import { UsageOverview } from "@/components/UsageOverview";
import { AccountSettings } from "@/components/AccountSettings";

export default function SettingsPage() {
  return (
    <main className="settings-shell">
      <header className="settings-topbar">
        <Link className="brand" href="/">
          <span className="brand-mark" aria-hidden="true">
            <span /><span /><span /><span />
          </span>
          <span>
            <strong>AI Studio</strong>
            <small>APP BUILDER</small>
          </span>
        </Link>
        <nav aria-label="Workspace">
          <Link href="/">Workspace</Link>
          <Link href="/approvals">Approvals</Link>
          <span aria-current="page">Settings</span>
        </nav>
      </header>
      <div className="settings-content">
        <div className="settings-title">
          <p className="eyebrow">PERSONAL WORKSPACE</p>
          <h1>Settings & connections</h1>
          <p>Manage the tools allowed to connect to your private AI Studio apps.</p>
        </div>
        <section className="settings-card">
          <div className="settings-section-heading">
            <span className="settings-icon" aria-hidden="true">$</span>
            <div>
              <p className="eyebrow">QUOTAS & ESTIMATES</p>
              <h2>Monthly AI usage</h2>
            </div>
          </div>
          <UsageOverview />
        </section>
        <AccountSettings />
        <McpTokenManager />
      </div>
      <footer className="auth-footer">
        Built by{" "}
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
