import Link from "next/link";
import { ApprovalsInbox } from "@/components/ApprovalsInbox";

export default function ApprovalsPage() {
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
          <span aria-current="page">Approvals</span>
          <Link href="/settings">Settings</Link>
        </nav>
      </header>
      <div className="settings-content">
        <div className="settings-title">
          <p className="eyebrow">HUMAN IN THE LOOP</p>
          <h1>Your approval inbox</h1>
          <p>
            An external agent may propose changes. Nothing gets written until
            you approve it here.
          </p>
        </div>
        <ApprovalsInbox />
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
