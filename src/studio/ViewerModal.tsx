"use client";

import { useState } from "react";
import { setFavoriteAction, softDeleteGenerationsAction } from "@/generation/actions";
import { useStudioStore } from "@/generation/store";

export function ViewerModal() {
  const viewerId = useStudioStore((s) => s.viewerId);
  const generations = useStudioStore((s) => s.generations);
  const setViewerId = useStudioStore((s) => s.setViewerId);
  const upsertGenerations = useStudioStore((s) => s.upsertGenerations);
  const setGenerations = useStudioStore((s) => s.setGenerations);
  const reuseGeneration = useStudioStore((s) => s.reuseGeneration);
  const setUndoBanner = useStudioStore((s) => s.setUndoBanner);

  const [copied, setCopied] = useState(false);

  if (!viewerId) return null;
  const gen = generations.find((g) => g.id === viewerId);
  if (!gen) return null;

  async function handleCopyPrompt() {
    await navigator.clipboard.writeText(gen!.prompt);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  async function handleFavorite() {
    const next = !gen!.isFavorite;
    upsertGenerations([{ ...gen!, isFavorite: next }]);
    await setFavoriteAction([gen!.id], next);
  }

  async function handleDelete() {
    setViewerId(null);
    setGenerations(generations.filter((g) => g.id !== gen!.id));
    setUndoBanner({ ids: [gen!.id], expiresAt: Date.now() + 6000 });
    await softDeleteGenerationsAction([gen!.id]);
  }

  return (
    <div className="modal-backdrop" onClick={() => setViewerId(null)}>
      <div className="modal-panel wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>
            {gen.modelLabel}{" "}
            <span style={{ fontSize: 12, color: "var(--text-muted)", fontWeight: 400 }}>
              · {gen.provider}
            </span>
          </h3>
          <button type="button" className="mini-btn" onClick={() => setViewerId(null)}>
            Close
          </button>
        </div>

        <div className="viewer-layout">
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {gen.outputs.map((out, idx) =>
              out.kind === "video" ? (
                <video
                  key={idx}
                  src={out.url}
                  controls
                  autoPlay
                  loop
                  style={{ width: "100%", borderRadius: 12, background: "#000" }}
                />
              ) : (
                <img
                  key={idx}
                  src={out.url}
                  alt={gen.prompt}
                  style={{ width: "100%", borderRadius: 12, display: "block" }}
                />
              ),
            )}
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div>
              <div className="field-label" style={{ marginBottom: 6 }}>
                Prompt
              </div>
              <div
                style={{
                  background: "var(--bg)",
                  border: "1px solid var(--border)",
                  borderRadius: 10,
                  padding: 12,
                  fontSize: 13,
                  lineHeight: 1.5,
                }}
              >
                {gen.prompt}
              </div>
            </div>

            <div>
              <div className="field-label" style={{ marginBottom: 6 }}>
                Resolved Settings
              </div>
              <pre
                style={{
                  margin: 0,
                  background: "var(--bg)",
                  border: "1px solid var(--border)",
                  borderRadius: 10,
                  padding: 10,
                  fontSize: 12,
                  overflowX: "auto",
                  color: "var(--text-muted)",
                }}
              >
                {JSON.stringify(gen.settings, null, 2)}
              </pre>
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              <button type="button" className="mini-btn accent" onClick={() => reuseGeneration(gen)}>
                Recreate in Composer
              </button>
              <button type="button" className="mini-btn" onClick={() => void handleCopyPrompt()}>
                {copied ? "Copied!" : "Copy Prompt"}
              </button>
              <button type="button" className="mini-btn" onClick={() => void handleFavorite()}>
                {gen.isFavorite ? "★ Favorited" : "☆ Favorite"}
              </button>
              {gen.outputs[0] && (
                <a
                  className="mini-btn"
                  href={gen.outputs[0].url}
                  download={`${gen.modelId}-${gen.id.slice(0, 8)}`}
                >
                  Download
                </a>
              )}
              <button type="button" className="mini-btn" onClick={() => void handleDelete()}>
                Delete
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
