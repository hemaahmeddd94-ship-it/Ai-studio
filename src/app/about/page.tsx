import Link from "next/link";

export default function AboutPage() {
  return (
    <main className="about-shell">
      <Link className="brand" href="/">
        <span className="brand-mark" aria-hidden="true">
          <span /><span /><span /><span />
        </span>
        <span>
          <strong>AI Studio</strong>
          <small>APP BUILDER</small>
        </span>
      </Link>
      <article className="about-card">
        <p className="eyebrow">ABOUT THE PROJECT</p>
        <h1>Useful tools should be easier to make—and safer to trust.</h1>
        <p>
          AI Studio turns a plain-language request into a validated,
          versioned internal app. Its interface is rendered from a typed
          specification and an allowlisted component registry, never from
          model-generated code or SQL.
        </p>
        <p>
          Built by <strong>Ibrahim Ahmed Ibrahim Eissa</strong> as an
          independent portfolio project.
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
