"use client";

import { useState } from "react";
import { MODEL_CATALOG } from "@/generation/catalog";
import { useStudioStore } from "@/generation/store";

export function ModelPickerModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const selectedModelId = useStudioStore((s) => s.selectedModelId);
  const setSelectedModel = useStudioStore((s) => s.setSelectedModel);
  const [query, setQuery] = useState("");
  const [surfaceFilter, setSurfaceFilter] = useState<"all" | "image" | "video">("all");

  if (!open) return null;

  const q = query.trim().toLowerCase();
  const filtered = MODEL_CATALOG.filter((m) => {
    if (surfaceFilter !== "all" && m.surface !== surfaceFilter) return false;
    if (!q) return true;
    return (
      m.label.toLowerCase().includes(q) ||
      m.providerLabel.toLowerCase().includes(q) ||
      m.description.toLowerCase().includes(q)
    );
  });

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>Select Model ({filtered.length})</h3>
          <button type="button" className="mini-btn" onClick={onClose}>
            Close
          </button>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <input
            className="field-input"
            style={{ flex: 1 }}
            placeholder="Search models (ComfyUI, Flux, Kling, Veo, Sora, Wan...)"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus
          />
          <div className="scope-tabs">
            {(["all", "image", "video"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                className={`scope-tab ${surfaceFilter === tab ? "active" : ""}`}
                onClick={() => setSurfaceFilter(tab)}
              >
                {tab === "all" ? "All" : tab === "image" ? "Image" : "Video"}
              </button>
            ))}
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {filtered.map((model) => {
            const active = model.id === selectedModelId;
            return (
              <button
                key={model.id}
                type="button"
                onClick={() => {
                  setSelectedModel(model.id);
                  onClose();
                }}
                style={{
                  textAlign: "left",
                  padding: "10px 12px",
                  borderRadius: 10,
                  border: active ? "1px solid var(--accent)" : "1px solid var(--border)",
                  background: active ? "rgba(209, 254, 23, 0.07)" : "var(--surface-2)",
                  cursor: "pointer",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 12,
                }}
              >
                <div>
                  <div style={{ fontWeight: 600, fontSize: 14 }}>
                    {model.label}{" "}
                    <span style={{ fontSize: 11, color: "var(--text-muted)", fontWeight: 400 }}>
                      · {model.providerLabel}
                    </span>
                  </div>
                  <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>
                    {model.description}
                  </div>
                </div>
                <span
                  style={{
                    fontSize: 11,
                    textTransform: "uppercase",
                    padding: "3px 8px",
                    borderRadius: 999,
                    background: "var(--surface)",
                    border: "1px solid var(--border)",
                    color: model.surface === "video" ? "var(--accent)" : "var(--text-muted)",
                  }}
                >
                  {model.surface}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
