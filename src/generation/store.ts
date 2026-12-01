"use client";

import { create } from "zustand";
import type { GenerationRecord, SessionState } from "@/generation/actions";
import { getModelById, MODEL_CATALOG, resolveModelSettings } from "@/generation/catalog";
import type { MediaAttachment, MediaRole } from "@/generation/catalog/types";
import type { StoredAsset } from "@/server/storage";

export type GalleryScope = "image" | "video" | "assets" | "favorites";

type StudioState = {
  session: SessionState;
  sessionLoaded: boolean;
  selectedModelId: string;
  prompt: string;
  media: Partial<Record<MediaRole, MediaAttachment[]>>;
  settingsByModel: Record<string, Record<string, string | number | boolean>>;
  generations: GenerationRecord[];
  assets: StoredAsset[];
  scope: GalleryScope;
  selectedIds: string[];
  viewerId: string | null;
  authModalOpen: boolean;
  keysModalOpen: boolean;
  assetPickerRole: MediaRole | null;
  undoBanner: { ids: string[]; expiresAt: number } | null;

  setSession: (session: SessionState) => void;
  setSelectedModel: (modelId: string) => void;
  setPrompt: (prompt: string) => void;
  setSetting: (modelId: string, key: string, value: string | number | boolean) => void;
  attachMedia: (role: MediaRole, item: MediaAttachment, max: number) => void;
  removeMedia: (role: MediaRole, id: string) => void;
  clearMedia: () => void;
  setGenerations: (items: GenerationRecord[]) => void;
  upsertGenerations: (items: GenerationRecord[]) => void;
  setAssets: (assets: StoredAsset[]) => void;
  addAsset: (asset: StoredAsset) => void;
  setScope: (scope: GalleryScope) => void;
  toggleSelect: (id: string) => void;
  clearSelection: () => void;
  setViewerId: (id: string | null) => void;
  setAuthModalOpen: (open: boolean) => void;
  setKeysModalOpen: (open: boolean) => void;
  setAssetPickerRole: (role: MediaRole | null) => void;
  setUndoBanner: (banner: { ids: string[]; expiresAt: number } | null) => void;
  reuseGeneration: (gen: GenerationRecord) => void;
};

export const useStudioStore = create<StudioState>((set, get) => ({
  session: { user: null, credentials: [] },
  sessionLoaded: false,
  selectedModelId: MODEL_CATALOG[0].id,
  prompt: "",
  media: {},
  settingsByModel: {},
  generations: [],
  assets: [],
  scope: "image",
  selectedIds: [],
  viewerId: null,
  authModalOpen: false,
  keysModalOpen: false,
  assetPickerRole: null,
  undoBanner: null,

  setSession: (session) => set({ session, sessionLoaded: true }),

  setSelectedModel: (modelId) => {
    const model = getModelById(modelId);
    const currentSettings = get().settingsByModel[modelId] ?? {};
    const resolved = resolveModelSettings(model, currentSettings);
    set((state) => ({
      selectedModelId: model.id,
      settingsByModel: { ...state.settingsByModel, [model.id]: resolved },
    }));
  },

  setPrompt: (prompt) => set({ prompt }),

  setSetting: (modelId, key, value) =>
    set((state) => ({
      settingsByModel: {
        ...state.settingsByModel,
        [modelId]: {
          ...(state.settingsByModel[modelId] ?? {}),
          [key]: value,
        },
      },
    })),

  attachMedia: (role, item, max) =>
    set((state) => {
      const prev = state.media[role] ?? [];
      const filtered = prev.filter((x) => x.id !== item.id);
      const next = [...filtered, item].slice(-max);
      return { media: { ...state.media, [role]: next } };
    }),

  removeMedia: (role, id) =>
    set((state) => ({
      media: {
        ...state.media,
        [role]: (state.media[role] ?? []).filter((x) => x.id !== id),
      },
    })),

  clearMedia: () => set({ media: {} }),

  setGenerations: (generations) => set({ generations }),

  upsertGenerations: (items) =>
    set((state) => {
      const map = new Map(state.generations.map((g) => [g.id, g]));
      for (const item of items) {
        map.set(item.id, item);
      }
      const next = Array.from(map.values()).sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
      return { generations: next };
    }),

  setAssets: (assets) => set({ assets }),
  addAsset: (asset) => set((state) => ({ assets: [asset, ...state.assets] })),
  setScope: (scope) => set({ scope, selectedIds: [] }),

  toggleSelect: (id) =>
    set((state) => ({
      selectedIds: state.selectedIds.includes(id)
        ? state.selectedIds.filter((x) => x !== id)
        : [...state.selectedIds, id],
    })),

  clearSelection: () => set({ selectedIds: [] }),
  setViewerId: (viewerId) => set({ viewerId }),
  setAuthModalOpen: (authModalOpen) => set({ authModalOpen }),
  setKeysModalOpen: (keysModalOpen) => set({ keysModalOpen }),
  setAssetPickerRole: (assetPickerRole) => set({ assetPickerRole }),
  setUndoBanner: (undoBanner) => set({ undoBanner }),

  reuseGeneration: (gen) => {
    try {
      const model = getModelById(gen.modelId);
      set((state) => ({
        selectedModelId: model.id,
        prompt: gen.prompt,
        media: gen.mediaInputs ?? {},
        settingsByModel: {
          ...state.settingsByModel,
          [model.id]: resolveModelSettings(model, gen.settings),
        },
        viewerId: null,
      }));
    } catch {
      set({ prompt: gen.prompt, viewerId: null });
    }
  },
}));
