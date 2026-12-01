"use client";

import { useEffect } from "react";
import {
  getSessionStateAction,
  listGenerationsAction,
  pollGenerationsAction,
} from "@/generation/actions";
import { useStudioStore } from "@/generation/store";
import type { StoredAsset } from "@/server/storage";
import { AssetPickerModal } from "./AssetPickerModal";
import { AuthModal } from "./AuthModal";
import { Composer } from "./Composer";
import { Gallery } from "./Gallery";
import { KeysModal } from "./KeysModal";
import { SelectionBar } from "./SelectionBar";
import { Topbar } from "./Topbar";
import { ViewerModal } from "./ViewerModal";

export function StudioApp() {
  const generations = useStudioStore((s) => s.generations);
  const undoBanner = useStudioStore((s) => s.undoBanner);
  const setSession = useStudioStore((s) => s.setSession);
  const setGenerations = useStudioStore((s) => s.setGenerations);
  const upsertGenerations = useStudioStore((s) => s.upsertGenerations);
  const setAssets = useStudioStore((s) => s.setAssets);
  const clearSelection = useStudioStore((s) => s.clearSelection);
  const setViewerId = useStudioStore((s) => s.setViewerId);
  const setUndoBanner = useStudioStore((s) => s.setUndoBanner);

  // Initial load from MongoDB
  useEffect(() => {
    let active = true;
    async function init() {
      const session = await getSessionStateAction();
      if (!active) return;
      setSession(session);
      if (session.user) {
        const [gens, assetsRes] = await Promise.all([
          listGenerationsAction(),
          fetch("/api/uploads").then((r) => (r.ok ? r.json() : { assets: [] })),
        ]);
        if (!active) return;
        setGenerations(gens);
        setAssets((assetsRes as { assets?: StoredAsset[] }).assets ?? []);
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, [setAssets, setGenerations, setSession]);

  // Poll in-flight jobs every 4 seconds
  const activeIdsKey = generations
    .filter((g) => g.status === "queued" || g.status === "running")
    .map((g) => g.id)
    .join(",");

  useEffect(() => {
    if (!activeIdsKey) return;
    const ids = activeIdsKey.split(",").filter(Boolean);
    const timer = setInterval(async () => {
      try {
        const updated = await pollGenerationsAction(ids);
        if (updated.length) upsertGenerations(updated);
      } catch {
        // Ignore transient poll errors
      }
    }, 4000);
    return () => clearInterval(timer);
  }, [activeIdsKey, upsertGenerations]);

  // Auto-expire 6s undo bar
  useEffect(() => {
    if (!undoBanner) return;
    const remaining = Math.max(0, undoBanner.expiresAt - Date.now());
    const timer = setTimeout(() => setUndoBanner(null), remaining);
    return () => clearTimeout(timer);
  }, [undoBanner, setUndoBanner]);

  // Escape exits selection & viewer
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        clearSelection();
        setViewerId(null);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [clearSelection, setViewerId]);

  return (
    <div className="studio-shell">
      <Topbar />
      <SelectionBar />
      <Gallery />
      <Composer />
      <AuthModal />
      <KeysModal />
      <AssetPickerModal />
      <ViewerModal />
    </div>
  );
}
