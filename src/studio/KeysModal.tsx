"use client";

import { useState } from "react";
import { deleteProviderKeyAction, saveProviderKeyAction } from "@/generation/actions";
import { PROVIDER_META } from "@/generation/catalog/types";
import { useStudioStore } from "@/generation/store";
import type { ProviderId } from "@/server/auth";

const PROVIDERS = Object.keys(PROVIDER_META) as ProviderId[];

export function KeysModal() {
  const open = useStudioStore((s) => s.keysModalOpen);
  const setOpen = useStudioStore((s) => s.setKeysModalOpen);
  const session = useStudioStore((s) => s.session);
  const setSession = useStudioStore((s) => s.setSession);

  const [draftKeys, setDraftKeys] = useState<Partial<Record<ProviderId, string>>>({});
  const [draftUrls, setDraftUrls] = useState<Partial<Record<ProviderId, string>>>({});
  const [busyProvider, setBusyProvider] = useState<ProviderId | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  if (!open) return null;

  const credMap = new Map(session.credentials.map((c) => [c.provider, c]));

  async function handleSave(provider: ProviderId) {
    setBusyProvider(provider);
    setMessage(null);
    try {
      const apiKey = draftKeys[provider] ?? "";
      const existingUrl = credMap.get(provider)?.baseUrl ?? PROVIDER_META[provider].defaultBaseUrl ?? "";
      const baseUrl = draftUrls[provider] !== undefined ? draftUrls[provider] : existingUrl;
      const updated = await saveProviderKeyAction({ provider, apiKey, baseUrl });
      setSession({ ...session, credentials: updated });
      setDraftKeys((prev) => ({ ...prev, [provider]: "" }));
      setMessage(`Saved ${PROVIDER_META[provider].label} configuration.`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Failed to save provider");
    } finally {
      setBusyProvider(null);
    }
  }

  async function handleDelete(provider: ProviderId) {
    setBusyProvider(provider);
    setMessage(null);
    try {
      const updated = await deleteProviderKeyAction(provider);
      setSession({ ...session, credentials: updated });
      setMessage(`Removed ${PROVIDER_META[provider].label}.`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Failed to remove provider");
    } finally {
      setBusyProvider(null);
    }
  }

  const localProviders = PROVIDERS.filter((p) => PROVIDER_META[p].category === "local");
  const cloudProviders = PROVIDERS.filter((p) => PROVIDER_META[p].category === "third-party");

  return (
    <div className="modal-backdrop" onClick={() => setOpen(false)}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>Provider Keys &amp; Local GPU Endpoints</h3>
          <button type="button" className="mini-btn" onClick={() => setOpen(false)}>
            Done
          </button>
        </div>

        <p style={{ margin: 0, fontSize: 13, color: "var(--text-muted)" }}>
          Keys are encrypted with AES-256-GCM before being stored in MongoDB and are only decrypted on the server during generation.
        </p>

        {message && (
          <div
            style={{
              padding: "8px 12px",
              borderRadius: 8,
              background: "rgba(209, 254, 23, 0.1)",
              border: "1px solid rgba(209, 254, 23, 0.35)",
              fontSize: 13,
            }}
          >
            {message}
          </div>
        )}

        <div style={{ fontSize: 12, fontWeight: 600, color: "var(--accent)", textTransform: "uppercase" }}>
          Your Local GPU / ComfyUI
        </div>
        {localProviders.map((provider) => renderCard(provider))}

        <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase", marginTop: 6 }}>
          Third-Party APIs You Control
        </div>
        {cloudProviders.map((provider) => renderCard(provider))}
      </div>
    </div>
  );

  function renderCard(provider: ProviderId) {
    const meta = PROVIDER_META[provider];
    const saved = credMap.get(provider);
    const isBusy = busyProvider === provider;

    return (
      <div key={provider} className="provider-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
          <div>
            <strong style={{ fontSize: 14 }}>{meta.label}</strong>
            <div style={{ fontSize: 12, color: "var(--text-muted)" }}>{meta.helpText}</div>
          </div>
          <span
            style={{
              fontSize: 11,
              padding: "2px 8px",
              borderRadius: 999,
              background: saved ? "rgba(209, 254, 23, 0.15)" : "var(--surface)",
              color: saved ? "var(--accent)" : "var(--text-dim)",
              border: "1px solid var(--border)",
            }}
          >
            {saved ? (saved.hasKey ? "Configured" : "URL saved") : "Not set"}
          </span>
        </div>

        {meta.needsBaseUrl && (
          <input
            className="field-input"
            type="url"
            placeholder={meta.defaultBaseUrl}
            value={draftUrls[provider] ?? saved?.baseUrl ?? meta.defaultBaseUrl ?? ""}
            onChange={(e) => setDraftUrls((p) => ({ ...p, [provider]: e.target.value }))}
          />
        )}

        <div style={{ display: "flex", gap: 8 }}>
          <input
            className="field-input"
            type="password"
            placeholder={saved?.hasKey ? "•••••••• (enter new key to replace)" : meta.placeholder}
            value={draftKeys[provider] ?? ""}
            onChange={(e) => setDraftKeys((p) => ({ ...p, [provider]: e.target.value }))}
          />
          <button
            type="button"
            className="mini-btn accent"
            disabled={isBusy}
            onClick={() => handleSave(provider)}
          >
            {isBusy ? "Saving..." : "Save"}
          </button>
          {saved && (
            <button
              type="button"
              className="mini-btn"
              disabled={isBusy}
              onClick={() => handleDelete(provider)}
            >
              Clear
            </button>
          )}
        </div>
      </div>
    );
  }
}
