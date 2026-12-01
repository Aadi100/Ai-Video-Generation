"use client";

import { setFavoriteAction, softDeleteGenerationsAction } from "@/generation/actions";
import { useStudioStore, type GalleryScope } from "@/generation/store";

const STARTER_PROMPTS = [
  "Cinematic portrait in warm neon rain, 35mm film grain, shallow depth of field",
  "Minimalist brutalist concrete villa overlooking misty ocean cliffs at dawn",
  "Slow-motion camera orbit around an iridescent glass sculpture in a dark studio",
];

export function Gallery() {
  const session = useStudioStore((s) => s.session);
  const generations = useStudioStore((s) => s.generations);
  const scope = useStudioStore((s) => s.scope);
  const selectedIds = useStudioStore((s) => s.selectedIds);

  const setScope = useStudioStore((s) => s.setScope);
  const setPrompt = useStudioStore((s) => s.setPrompt);
  const toggleSelect = useStudioStore((s) => s.toggleSelect);
  const setViewerId = useStudioStore((s) => s.setViewerId);
  const upsertGenerations = useStudioStore((s) => s.upsertGenerations);
  const setGenerations = useStudioStore((s) => s.setGenerations);
  const reuseGeneration = useStudioStore((s) => s.reuseGeneration);
  const setUndoBanner = useStudioStore((s) => s.setUndoBanner);
  const setAuthModalOpen = useStudioStore((s) => s.setAuthModalOpen);
  const setKeysModalOpen = useStudioStore((s) => s.setKeysModalOpen);

  const filtered = generations.filter((g) => {
    if (scope === "favorites") return g.isFavorite;
    if (scope === "assets") return g.status === "completed" && g.outputs.length > 0;
    return g.surface === scope;
  });

  async function handleFavorite(id: string, nextFav: boolean) {
    const target = generations.find((g) => g.id === id);
    if (!target) return;
    upsertGenerations([{ ...target, isFavorite: nextFav }]);
    await setFavoriteAction([id], nextFav);
  }

  async function handleDelete(id: string) {
    setGenerations(generations.filter((g) => g.id !== id));
    setUndoBanner({ ids: [id], expiresAt: Date.now() + 6000 });
    await softDeleteGenerationsAction([id]);
  }

  const tabs: Array<{ id: GalleryScope; label: string }> = [
    { id: "image", label: "Images" },
    { id: "video", label: "Videos" },
    { id: "assets", label: "Assets" },
    { id: "favorites", label: "Favorites" },
  ];

  return (
    <main className="studio-main">
      <div className="scope-rail">
        <div className="scope-tabs" role="tablist">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={scope === tab.id}
              className={`scope-tab ${scope === tab.id ? "active" : ""}`}
              onClick={() => setScope(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <span style={{ fontSize: 12, color: "var(--text-dim)" }}>
          {filtered.length} run{filtered.length === 1 ? "" : "s"} · Local Disk + MongoDB
        </span>
      </div>

      {!session.user ? (
        <div className="empty-state">
          <h2>Welcome to your self-hosted AI studio</h2>
          <p>
            Sign in or create an account to configure your local ComfyUI GPU server or BYOK cloud APIs (fal.ai, Replicate, Google Gemini/Veo, Runware, OpenAI).
          </p>
          <div className="starter-row">
            <button type="button" className="pill-btn primary" onClick={() => setAuthModalOpen(true)}>
              Sign in / Create Account
            </button>
          </div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="empty-state">
          <h2>No {scope} runs yet</h2>
          <p>
            Pick a starter prompt below or configure your Local GPU / API keys to generate your first run.
          </p>
          <div className="starter-row">
            {STARTER_PROMPTS.map((p) => (
              <button
                key={p}
                type="button"
                className="pill-btn"
                onClick={() => setPrompt(p)}
              >
                {p.slice(0, 46)}…
              </button>
            ))}
            {session.credentials.length === 0 && (
              <button type="button" className="pill-btn primary" onClick={() => setKeysModalOpen(true)}>
                Configure Providers
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="gallery-grid">
          {filtered.map((gen) => {
            const isSelected = selectedIds.includes(gen.id);
            const firstOut = gen.outputs[0];

            return (
              <article key={gen.id} className={`tile ${isSelected ? "selected" : ""}`}>
                {gen.status === "queued" || gen.status === "running" ? (
                  <div className="tile-skeleton">
                    <span className="lamp busy" />
                    <strong>{gen.modelLabel}</strong>
                    <span>{gen.status === "queued" ? "Queued..." : "Generating on backend..."}</span>
                  </div>
                ) : gen.status === "failed" ? (
                  <div className="tile-error">
                    <strong style={{ fontSize: 13 }}>{gen.modelLabel}</strong>
                    <div className="tile-error-msg">{gen.errorMessage || "Generation failed"}</div>
                    <div style={{ display: "flex", gap: 8 }}>
                      <button
                        type="button"
                        className="mini-btn"
                        onClick={() => reuseGeneration(gen)}
                      >
                        Retry in Composer
                      </button>
                      <button
                        type="button"
                        className="mini-btn"
                        onClick={() => void handleDelete(gen.id)}
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                ) : firstOut ? (
                  <div className="tile-media" onClick={() => setViewerId(gen.id)}>
                    {firstOut.kind === "video" ? (
                      <video src={firstOut.url} muted loop playsInline autoPlay />
                    ) : (
                      <img src={firstOut.url} alt={gen.prompt} loading="lazy" />
                    )}

                    <div className="tile-overlay">
                      <div className="tile-overlay-top">
                        <button
                          type="button"
                          className="icon-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleSelect(gen.id);
                          }}
                          title="Select"
                        >
                          {isSelected ? "✓" : "○"}
                        </button>
                        <button
                          type="button"
                          className={`icon-btn ${gen.isFavorite ? "fav" : ""}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleFavorite(gen.id, !gen.isFavorite);
                          }}
                          title="Favorite"
                        >
                          ★
                        </button>
                      </div>

                      <div className="tile-overlay-bottom">
                        <button
                          type="button"
                          className="mini-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            reuseGeneration(gen);
                          }}
                        >
                          Reuse
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleDelete(gen.id);
                          }}
                          title="Delete"
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                  </div>
                ) : null}

                <div className="tile-footer">
                  <span className="tile-prompt" title={gen.prompt}>
                    {gen.prompt}
                  </span>
                  <span className="tile-badge">{gen.modelLabel}</span>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
