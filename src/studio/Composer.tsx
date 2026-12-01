"use client";

import { useState } from "react";
import {
  listGenerationsAction,
  restoreGenerationsAction,
  submitGenerationAction,
} from "@/generation/actions";
import { getModelById, resolveModelSettings } from "@/generation/catalog";
import { PROVIDER_META, type MediaRole } from "@/generation/catalog/types";
import { useStudioStore } from "@/generation/store";
import type { StoredAsset } from "@/server/storage";
import { ModelPickerModal } from "./ModelPicker";

export function Composer() {
  const session = useStudioStore((s) => s.session);
  const selectedModelId = useStudioStore((s) => s.selectedModelId);
  const prompt = useStudioStore((s) => s.prompt);
  const media = useStudioStore((s) => s.media);
  const settingsByModel = useStudioStore((s) => s.settingsByModel);
  const undoBanner = useStudioStore((s) => s.undoBanner);

  const setPrompt = useStudioStore((s) => s.setPrompt);
  const setSetting = useStudioStore((s) => s.setSetting);
  const removeMedia = useStudioStore((s) => s.removeMedia);
  const setAssetPickerRole = useStudioStore((s) => s.setAssetPickerRole);
  const setAuthModalOpen = useStudioStore((s) => s.setAuthModalOpen);
  const setKeysModalOpen = useStudioStore((s) => s.setKeysModalOpen);
  const upsertGenerations = useStudioStore((s) => s.upsertGenerations);
  const setGenerations = useStudioStore((s) => s.setGenerations);
  const setAssets = useStudioStore((s) => s.setAssets);
  const setUndoBanner = useStudioStore((s) => s.setUndoBanner);
  const setScope = useStudioStore((s) => s.setScope);

  const [pickerOpen, setPickerOpen] = useState(false);
  const [workflowModalOpen, setWorkflowModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [batchCount, setBatchCount] = useState(1);
  const [error, setError] = useState<string | null>(null);

  const model = getModelById(selectedModelId);
  const settings = resolveModelSettings(model, settingsByModel[model.id] ?? {});
  const providerMeta = PROVIDER_META[model.provider];
  const hasProviderCred = session.credentials.some((c) => c.provider === model.provider);

  async function handleSubmit() {
    setError(null);
    if (!session.user) {
      setAuthModalOpen(true);
      return;
    }
    if (providerMeta.needsApiKey && !hasProviderCred) {
      setKeysModalOpen(true);
      return;
    }
    if (!prompt.trim()) {
      setError("Enter a prompt first.");
      return;
    }

    setSubmitting(true);
    try {
      const runsToSubmit = model.supportsBatch ? 1 : batchCount;
      const effectiveSettings =
        model.supportsBatch && "batchSize" in model.settings
          ? { ...settings, batchSize: String(batchCount) }
          : settings;

      const created = await Promise.all(
        Array.from({ length: runsToSubmit }).map(() =>
          submitGenerationAction({
            model: model.id,
            prompt,
            media,
            settings: effectiveSettings,
          }),
        ),
      );
      upsertGenerations(created);
      setScope(model.surface);

      const assetsRes = await fetch("/api/uploads");
      if (assetsRes.ok) {
        const payload = (await assetsRes.json()) as { assets?: StoredAsset[] };
        if (payload.assets) setAssets(payload.assets);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit generation");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUndoDelete() {
    if (!undoBanner) return;
    const ids = undoBanner.ids;
    setUndoBanner(null);
    await restoreGenerationsAction(ids);
    const refreshed = await listGenerationsAction();
    setGenerations(refreshed);
  }

  const roleEntries = Object.entries(model.roles) as Array<
    [MediaRole, NonNullable<(typeof model.roles)[MediaRole]>]
  >;

  return (
    <>
      <div className="composer-dock">
        {undoBanner && (
          <div className="undo-strip">
            <span>Deleted {undoBanner.ids.length} item(s)</span>
            <button type="button" className="mini-btn accent" onClick={handleUndoDelete}>
              Undo
            </button>
          </div>
        )}

        <div className="composer-card">
          {error && <div className="error-banner">{error}</div>}

          <div className="composer-top">
            <textarea
              className="composer-textarea"
              placeholder={`Describe your ${model.surface} for ${model.label}... (Ctrl/Cmd + Enter)`}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                  e.preventDefault();
                  void handleSubmit();
                }
              }}
            />
          </div>

          {roleEntries.length > 0 && (
            <div className="composer-controls">
              {roleEntries.map(([role, spec]) => {
                const attached = media[role] ?? [];
                return (
                  <div key={role} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <button
                      type="button"
                      className="mini-btn"
                      onClick={() => {
                        if (!session.user) setAuthModalOpen(true);
                        else setAssetPickerRole(role);
                      }}
                    >
                      + {spec.label} ({attached.length}/{spec.max})
                    </button>
                    {attached.map((att) => (
                      <span key={att.id} className="media-chip">
                        {att.kind === "image" && <img src={att.url} alt={att.fileName} />}
                        <span>{att.fileName.slice(0, 16)}</span>
                        <button
                          type="button"
                          onClick={() => removeMedia(role, att.id)}
                          style={{
                            background: "none",
                            border: 0,
                            cursor: "pointer",
                            color: "var(--text-muted)",
                            padding: 0,
                          }}
                          title="Remove attachment"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                );
              })}
            </div>
          )}

          <div className="composer-bottom">
            <div className="composer-controls">
              <button type="button" className="mini-btn" onClick={() => setPickerOpen(true)}>
                <strong>{model.label}</strong>
                <span style={{ color: "var(--text-muted)" }}>· {model.providerLabel}</span>
                <span>▾</span>
              </button>

              {Object.entries(model.settings).map(([key, spec]) => {
                if (key === "batchSize") return null;
                if (spec.type === "string" && spec.multiline) {
                  return (
                    <button
                      key={key}
                      type="button"
                      className="mini-btn"
                      onClick={() => setWorkflowModalOpen(true)}
                    >
                      {String(settings[key] || "").trim() ? "Workflow JSON ✓" : spec.label}
                    </button>
                  );
                }
                if (spec.type === "enum") {
                  return (
                    <select
                      key={key}
                      className="mini-select"
                      value={String(settings[key])}
                      onChange={(e) => setSetting(model.id, key, e.target.value)}
                      title={spec.label}
                    >
                      {spec.values.map((v) => (
                        <option key={v} value={v}>
                          {spec.label}: {v}
                        </option>
                      ))}
                    </select>
                  );
                }
                if (spec.type === "number") {
                  return (
                    <label key={key} style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 12 }}>
                      <span style={{ color: "var(--text-muted)" }}>{spec.label}</span>
                      <input
                        className="mini-input"
                        type="number"
                        style={{ width: 64 }}
                        min={spec.min}
                        max={spec.max}
                        step={spec.step}
                        value={Number(settings[key])}
                        onChange={(e) => setSetting(model.id, key, Number(e.target.value))}
                      />
                    </label>
                  );
                }
                if (spec.type === "boolean") {
                  return (
                    <button
                      key={key}
                      type="button"
                      className="mini-btn"
                      onClick={() => setSetting(model.id, key, !settings[key])}
                      style={{
                        borderColor: settings[key] ? "var(--accent)" : undefined,
                        color: settings[key] ? "var(--accent)" : undefined,
                      }}
                    >
                      {spec.label}: {settings[key] ? "On" : "Off"}
                    </button>
                  );
                }
                return (
                  <input
                    key={key}
                    className="mini-input"
                    type="text"
                    style={{ width: 150 }}
                    placeholder={spec.placeholder || spec.label}
                    value={String(settings[key] ?? "")}
                    onChange={(e) => setSetting(model.id, key, e.target.value)}
                    title={spec.label}
                  />
                );
              })}

              <select
                className="mini-select"
                value={batchCount}
                onChange={(e) => setBatchCount(Number(e.target.value))}
                title="Batch count"
              >
                {[1, 2, 3, 4].map((n) => (
                  <option key={n} value={n}>
                    ×{n}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              className="pill-btn primary"
              disabled={submitting}
              onClick={() => void handleSubmit()}
            >
              {submitting ? "Submitting..." : `Generate ${model.surface === "video" ? "Video" : "Image"}`}
            </button>
          </div>
        </div>
      </div>

      <ModelPickerModal open={pickerOpen} onClose={() => setPickerOpen(false)} />

      {workflowModalOpen && (
        <div className="modal-backdrop" onClick={() => setWorkflowModalOpen(false)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>ComfyUI API Workflow JSON</h3>
              <button type="button" className="mini-btn" onClick={() => setWorkflowModalOpen(false)}>
                Save &amp; Close
              </button>
            </div>
            <p style={{ margin: 0, fontSize: 13, color: "var(--text-muted)" }}>
              Paste ComfyUI API-format JSON (exported via &ldquo;Save (API Format)&rdquo;). Use{" "}
              <code>{"{{PROMPT}}"}</code> and <code>{"{{IMAGE_NAME}}"}</code> placeholders.
            </p>
            <textarea
              className="field-textarea"
              rows={12}
              value={String(settings.workflowJson ?? "")}
              onChange={(e) => setSetting(model.id, "workflowJson", e.target.value)}
              placeholder='{"3": {"class_type": "KSampler", ...}}'
            />
          </div>
        </div>
      )}
    </>
  );
}
