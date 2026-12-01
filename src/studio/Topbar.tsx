"use client";

import { BRAND } from "@/config/brand";
import { logoutAction } from "@/generation/actions";
import { useStudioStore } from "@/generation/store";

export function Topbar() {
  const session = useStudioStore((s) => s.session);
  const generations = useStudioStore((s) => s.generations);
  const setSession = useStudioStore((s) => s.setSession);
  const setGenerations = useStudioStore((s) => s.setGenerations);
  const setAssets = useStudioStore((s) => s.setAssets);
  const setAuthModalOpen = useStudioStore((s) => s.setAuthModalOpen);
  const setKeysModalOpen = useStudioStore((s) => s.setKeysModalOpen);

  const inFlight = generations.some((g) => g.status === "queued" || g.status === "running");
  const configuredCount = session.credentials.length;

  async function handleLogout() {
    await logoutAction();
    setSession({ user: null, credentials: [] });
    setGenerations([]);
    setAssets([]);
  }

  return (
    <header className="studio-topbar">
      <div className="brand-mark">
        <span className="brand-glyph">{BRAND.shortName[0]}</span>
        <span>{BRAND.name}</span>
        <span className="brand-sub">{BRAND.storageLabel}</span>
      </div>

      <div className="topbar-actions">
        <button
          type="button"
          className="pill-btn"
          onClick={() => {
            if (!session.user) {
              setAuthModalOpen(true);
            } else {
              setKeysModalOpen(true);
            }
          }}
          title="Configure fal.ai, Replicate, Google, Runware, OpenAI, ComfyUI & Local GPU servers"
        >
          <span className={`lamp ${inFlight ? "busy" : configuredCount > 0 ? "ok" : ""}`} />
          <span>
            {inFlight
              ? "Generating..."
              : configuredCount > 0
                ? `Providers (${configuredCount})`
                : "Add Providers"}
          </span>
        </button>

        {session.user ? (
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{ fontSize: 13, color: "var(--text-muted)" }}>
              {session.user.displayName}
            </span>
            <button type="button" className="pill-btn" onClick={handleLogout}>
              Sign out
            </button>
          </div>
        ) : (
          <button
            type="button"
            className="pill-btn primary"
            onClick={() => setAuthModalOpen(true)}
          >
            Sign in
          </button>
        )}
      </div>
    </header>
  );
}
