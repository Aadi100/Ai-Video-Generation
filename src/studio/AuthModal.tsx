"use client";

import { useState } from "react";
import { BRAND } from "@/config/brand";
import { listGenerationsAction, loginAction, registerAction } from "@/generation/actions";
import { useStudioStore } from "@/generation/store";

export function AuthModal() {
  const open = useStudioStore((s) => s.authModalOpen);
  const setOpen = useStudioStore((s) => s.setAuthModalOpen);
  const setSession = useStudioStore((s) => s.setSession);
  const setGenerations = useStudioStore((s) => s.setGenerations);
  const setAssets = useStudioStore((s) => s.setAssets);

  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const nextSession =
        mode === "login"
          ? await loginAction({ email, password })
          : await registerAction({ email, displayName, password });
      setSession(nextSession);
      const [gens, assetsRes] = await Promise.all([
        listGenerationsAction(),
        fetch("/api/uploads").then((r) => (r.ok ? r.json() : { assets: [] })),
      ]);
      setGenerations(gens);
      setAssets(assetsRes.assets ?? []);
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={() => setOpen(false)}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 440 }}>
        <div className="modal-header">
          <h3>{mode === "login" ? `Sign in to ${BRAND.name}` : `Create ${BRAND.name} Account`}</h3>
          <button type="button" className="mini-btn" onClick={() => setOpen(false)}>
            Close
          </button>
        </div>

        <p style={{ margin: 0, fontSize: 13, color: "var(--text-muted)" }}>
          Accounts, encrypted provider keys, local uploads, and generation history are persisted in MongoDB.
        </p>

        {error && <div className="error-banner">{error}</div>}

        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {mode === "register" && (
            <div className="field-group">
              <label className="field-label">Display name</label>
              <input
                className="field-input"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Abdul"
              />
            </div>
          )}

          <div className="field-group">
            <label className="field-label">Email</label>
            <input
              className="field-input"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
          </div>

          <div className="field-group">
            <label className="field-label">Password</label>
            <input
              className="field-input"
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 6 characters"
            />
          </div>

          <button type="submit" className="pill-btn primary" disabled={busy} style={{ justifyContent: "center" }}>
            {busy ? "Please wait..." : mode === "login" ? "Sign in" : "Create account"}
          </button>
        </form>

        <div style={{ fontSize: 13, color: "var(--text-muted)", textAlign: "center" }}>
          {mode === "login" ? (
            <>
              Need an account?{" "}
              <button
                type="button"
                onClick={() => {
                  setMode("register");
                  setError(null);
                }}
                style={{ background: "none", border: 0, color: "var(--accent)", cursor: "pointer" }}
              >
                Register
              </button>
            </>
          ) : (
            <>
              Already have an account?{" "}
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setError(null);
                }}
                style={{ background: "none", border: 0, color: "var(--accent)", cursor: "pointer" }}
              >
                Sign in
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
