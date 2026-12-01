"use client";

import { useState } from "react";
import { getModelById } from "@/generation/catalog";
import { useStudioStore } from "@/generation/store";
import type { StoredAsset } from "@/server/storage";

export function AssetPickerModal() {
  const role = useStudioStore((s) => s.assetPickerRole);
  const setRole = useStudioStore((s) => s.setAssetPickerRole);
  const selectedModelId = useStudioStore((s) => s.selectedModelId);
  const assets = useStudioStore((s) => s.assets);
  const addAsset = useStudioStore((s) => s.addAsset);
  const attachMedia = useStudioStore((s) => s.attachMedia);

  const [tab, setTab] = useState<"uploads" | "generated">("uploads");
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!role) return null;

  const model = getModelById(selectedModelId);
  const roleSpec = model.roles[role];
  const expectedKind = roleSpec?.kind ?? "image";
  const max = roleSpec?.max ?? 1;

  const filtered = assets.filter(
    (a) => a.kind === expectedKind && (tab === "uploads" ? a.source === "upload" : a.source === "generated"),
  );

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !role) return;
    setUploading(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/uploads", { method: "POST", body: form });
      const data = (await res.json()) as { asset?: StoredAsset; error?: string };
      if (!res.ok || !data.asset) {
        throw new Error(data.error || "Upload failed");
      }
      addAsset(data.asset);
      attachMedia(
        role,
        {
          id: data.asset.id,
          url: data.asset.url,
          kind: data.asset.kind,
          fileName: data.asset.fileName,
        },
        max,
      );
      setRole(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={() => setRole(null)}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>Attach {roleSpec?.label ?? role} ({expectedKind})</h3>
          <button type="button" className="mini-btn" onClick={() => setRole(null)}>
            Close
          </button>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <div className="scope-tabs">
            <button
              type="button"
              className={`scope-tab ${tab === "uploads" ? "active" : ""}`}
              onClick={() => setTab("uploads")}
            >
              Local Uploads
            </button>
            <button
              type="button"
              className={`scope-tab ${tab === "generated" ? "active" : ""}`}
              onClick={() => setTab("generated")}
            >
              Generated Runs
            </button>
          </div>

          <label className="pill-btn primary" style={{ cursor: "pointer" }}>
            <input
              type="file"
              accept={`${expectedKind}/*`}
              style={{ display: "none" }}
              onChange={handleFileUpload}
              disabled={uploading}
            />
            {uploading ? "Uploading to local disk..." : `Upload ${expectedKind}`}
          </label>
        </div>

        {error && <div className="error-banner">{error}</div>}

        {filtered.length === 0 ? (
          <div style={{ padding: 32, textAlign: "center", color: "var(--text-muted)", fontSize: 13 }}>
            No {tab === "uploads" ? "uploaded" : "generated"} {expectedKind} files yet.
          </div>
        ) : (
          <div className="asset-grid">
            {filtered.map((asset) => (
              <button
                key={asset.id}
                type="button"
                className="asset-card"
                onClick={() => {
                  attachMedia(
                    role,
                    {
                      id: asset.id,
                      url: asset.url,
                      kind: asset.kind,
                      fileName: asset.fileName,
                    },
                    max,
                  );
                  setRole(null);
                }}
              >
                {asset.kind === "video" ? (
                  <video src={asset.url} muted playsInline />
                ) : (
                  <img src={asset.url} alt={asset.fileName} />
                )}
                <div className="asset-card-name">{asset.fileName}</div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
