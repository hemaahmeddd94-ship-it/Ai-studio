import Link from "next/link";
import { AuditLog } from "@/components/AuditLog";

export default function AuditPage() {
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
          <span aria-current="page">Audit log</span>
          <Link href="/settings">Settings</Link>
        </nav>
      </header>
      <div className="settings-content">
        <div className="settings-title">
          <p className="eyebrow">ACCOUNTABILITY</p>
          <h1>Action history</h1>
          <p>
            Review agent proposals and the human decisions that approved or
            rejected them.
          </p>
        </div>
        <AuditLog />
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
