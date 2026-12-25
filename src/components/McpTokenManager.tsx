"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth-client";

type TokenSummary = {
  id: string;
  name: string;
  createdAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
};

export function McpTokenManager() {
  const { data: session, isPending } = authClient.useSession();
  const userId = session?.user.id;
  const [tokens, setTokens] = useState<TokenSummary[]>([]);
  const [name, setName] = useState("");
  const [revealedToken, setRevealedToken] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!userId) {
      return;
    }
    let cancelled = false;

    async function loadTokens() {
      try {
        const response = await fetch("/api/mcp-tokens", {
          cache: "no-store",
        });
        const body = (await response.json()) as {
          tokens?: TokenSummary[];
          error?: string;
        };
        if (!response.ok || !body.tokens) {
          throw new Error(body.error ?? "MCP tokens could not be loaded.");
        }
        if (!cancelled) {
          setTokens(body.tokens);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "MCP tokens could not be loaded.",
          );
        }
      }
    }

    void loadTokens();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  useEffect(
    () => () => {
      if (resetTimer.current) {
        clearTimeout(resetTimer.current);
      }
    },
    [],
  );

  async function createToken(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    setMessage("");
    setRevealedToken("");
    try {
      const response = await fetch("/api/mcp-tokens", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const body = (await response.json()) as TokenSummary & {
        token?: string;
        error?: string;
      };
      if (!response.ok || !body.token) {
        throw new Error(body.error ?? "An MCP token could not be created.");
      }
      const { token, ...summary } = body;
      setTokens((current) => [summary, ...current]);
      setRevealedToken(token);
      setName("");
      setMessage("Copy this token now. It will not be shown again.");
    } catch (createError) {
      setError(
        createError instanceof Error
          ? createError.message
          : "An MCP token could not be created.",
      );
    } finally {
      setPending(false);
    }
  }

  async function revokeToken(tokenId: string) {
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/mcp-tokens/${tokenId}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        const body = (await response.json()) as { error?: string };
        throw new Error(body.error ?? "This token could not be revoked.");
      }
      const revokedAt = new Date().toISOString();
      setTokens((current) =>
        current.map((token) =>
          token.id === tokenId ? { ...token, revokedAt } : token,
        ),
      );
      setMessage("MCP token revoked.");
    } catch (revokeError) {
      setError(
        revokeError instanceof Error
          ? revokeError.message
          : "This token could not be revoked.",
      );
    }
  }

  async function copyToken() {
    try {
      await navigator.clipboard.writeText(revealedToken);
      setMessage("Token copied. Keep it private; anyone with it can access your apps.");
      if (resetTimer.current) {
        clearTimeout(resetTimer.current);
      }
      resetTimer.current = setTimeout(() => setRevealedToken(""), 60_000);
    } catch {
      setMessage(
        "Clipboard access is unavailable. Copy the token from the field before leaving this page.",
      );
    }
  }

  if (isPending) {
    return <div className="demo-state" role="status">Checking your account…</div>;
  }
  if (!session) {
    return (
      <div className="settings-login">
        <h2>Sign in to manage MCP access.</h2>
        <p>Tokens are private credentials for your own apps and records.</p>
        <Link className="button button-primary" href="/login">Sign in</Link>
      </div>
    );
  }

  return (
    <div className="settings-grid">
      <section className="settings-card">
        <div className="settings-section-heading">
          <span className="settings-icon" aria-hidden="true">⌘</span>
          <div>
            <p className="eyebrow">MODEL CONTEXT PROTOCOL</p>
            <h2>Connect your private workspace.</h2>
          </div>
        </div>
        <p className="settings-intro">
          MCP clients can read your app specifications and records and suggest
          new records. Suggested writes stay pending until you approve them in
          AI Studio.
        </p>
        <div className="settings-scope">
          <strong>This token can</strong>
          <ul>
            <li>List apps in your account and read their validated AppSpecs.</li>
            <li>Read your saved records and pending approvals.</li>
            <li>Propose a validated record that requires human approval.</li>
          </ul>
          <span>It cannot directly create, update, or delete records.</span>
        </div>

        <form className="token-create-form" onSubmit={createToken}>
          <label className="field-label" htmlFor="token-name">Token name</label>
          <div className="token-create-row">
            <input
              className="field-input"
              id="token-name"
              maxLength={48}
              minLength={2}
              onChange={(event) => setName(event.target.value)}
              placeholder="Claude Desktop"
              required
              value={name}
            />
            <button
              className="button button-primary"
              disabled={pending || name.trim().length < 2}
            >
              {pending ? "Creating…" : "Create token"}
            </button>
          </div>
        </form>

        {revealedToken && (
          <div className="token-reveal">
            <label className="field-label" htmlFor="new-token">
              One-time token · copy it now
            </label>
            <div className="token-create-row">
              <input
                className="field-input token-value"
                id="new-token"
                onChange={(event) => setRevealedToken(event.target.value)}
                spellCheck={false}
                value={revealedToken}
              />
              <button
                className="button button-outline"
                onClick={() => void copyToken()}
                type="button"
              >
                Copy token
              </button>
            </div>
            <pre>
{`{
  "mcpServers": {
    "ai-studio": {
      "url": "https://YOUR-DOMAIN/api/mcp",
      "headers": {
        "Authorization": "Bearer ${revealedToken}"
      }
    }
  }
}`}
            </pre>
          </div>
        )}
        {error && <p className="form-error" role="alert">{error}</p>}
        {message && <p className="document-message" role="status">{message}</p>}
      </section>

      <section className="settings-card">
        <div className="settings-section-heading">
          <span className="settings-icon" aria-hidden="true">◉</span>
          <div>
            <p className="eyebrow">CREDENTIALS</p>
            <h2>Your MCP tokens.</h2>
          </div>
        </div>
        <p className="settings-intro">
          Tokens are shown once, stored as a one-way hash, and can be revoked at
          any time. You can create up to five.
        </p>
        {tokens.length === 0 ? (
          <div className="documents-empty">
            <span aria-hidden="true">⌘</span>
            <p>No MCP tokens yet.</p>
            <small>Create a scoped credential for an MCP client.</small>
          </div>
        ) : (
          <ul className="token-list">
            {tokens.map((token) => (
              <li className="token-item" key={token.id}>
                <span className={`token-status${token.revokedAt ? " revoked" : ""}`} />
                <span className="token-details">
                  <strong>{token.name}</strong>
                  <small>
                    {token.revokedAt
                      ? `Revoked ${new Date(token.revokedAt).toLocaleDateString()}`
                      : token.lastUsedAt
                        ? `Last used ${new Date(token.lastUsedAt).toLocaleDateString()}`
                        : `Created ${new Date(token.createdAt).toLocaleDateString()}`}
                  </small>
                </span>
                {!token.revokedAt && (
                  <button
                    className="document-remove"
                    onClick={() => void revokeToken(token.id)}
                    type="button"
                  >
                    Revoke
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
