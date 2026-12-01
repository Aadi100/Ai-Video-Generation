"use client";

import { setFavoriteAction, softDeleteGenerationsAction } from "@/generation/actions";
import { useStudioStore } from "@/generation/store";

export function SelectionBar() {
  const selectedIds = useStudioStore((s) => s.selectedIds);
  const generations = useStudioStore((s) => s.generations);
  const clearSelection = useStudioStore((s) => s.clearSelection);
  const upsertGenerations = useStudioStore((s) => s.upsertGenerations);
  const setGenerations = useStudioStore((s) => s.setGenerations);
  const setUndoBanner = useStudioStore((s) => s.setUndoBanner);

  if (selectedIds.length === 0) return null;

  async function handleBulkFavorite(fav: boolean) {
    const targets = generations.filter((g) => selectedIds.includes(g.id));
    upsertGenerations(targets.map((t) => ({ ...t, isFavorite: fav })));
    await setFavoriteAction(selectedIds, fav);
    clearSelection();
  }

  async function handleBulkDelete() {
    const ids = [...selectedIds];
    setGenerations(generations.filter((g) => !ids.includes(g.id)));
    clearSelection();
    setUndoBanner({ ids, expiresAt: Date.now() + 6000 });
    await softDeleteGenerationsAction(ids);
  }

  function handleBulkDownload() {
    for (const gen of generations) {
      if (!selectedIds.includes(gen.id)) continue;
      for (const out of gen.outputs) {
        const a = document.createElement("a");
        a.href = out.url;
        a.download = `${gen.modelId}-${gen.id.slice(0, 6)}`;
        document.body.appendChild(a);
        a.click();
        a.remove();
      }
    }
  }

  return (
    <div className="selection-bar">
      <strong>{selectedIds.length} selected</strong>
      <button type="button" className="mini-btn" onClick={handleBulkDownload}>
        Download
      </button>
      <button type="button" className="mini-btn" onClick={() => void handleBulkFavorite(true)}>
        Favorite
      </button>
      <button type="button" className="mini-btn" onClick={() => void handleBulkDelete()}>
        Delete
      </button>
      <button type="button" className="mini-btn" onClick={clearSelection}>
        Esc
      </button>
    </div>
  );
}
