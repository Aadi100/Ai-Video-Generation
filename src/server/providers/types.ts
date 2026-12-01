import type { GenerationPlane, ModelEntry } from "@/generation/catalog/types";

export type GeneratedOutput = {
  remoteUrl: string;
  kind: "image" | "video";
  headers?: Record<string, string>;
};

export type ProviderSubmitResult =
  | {
      kind: "completed";
      outputs: GeneratedOutput[];
    }
  | {
      kind: "queued";
      externalRequestId: string;
      meta?: Record<string, unknown>;
    };

export type ProviderPollResult =
  | { status: "queued" | "running" }
  | { status: "completed"; outputs: GeneratedOutput[] }
  | { status: "failed"; error: string };

export type ProviderContext = {
  model: ModelEntry;
  plane: GenerationPlane;
  apiKey: string;
  baseUrl: string;
};

export type PollContext = {
  model: ModelEntry;
  externalRequestId: string;
  meta: Record<string, unknown>;
  apiKey: string;
  baseUrl: string;
};

export function aspectToDimensions(aspect: string, longEdge = 1024): { width: number; height: number } {
  const parts = aspect.split(":").map(Number);
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { width: longEdge, height: longEdge };
  }
  const [w, h] = parts;
  if (w >= h) {
    const height = Math.round((longEdge * (h / w)) / 8) * 8;
    return { width: longEdge, height: Math.max(256, height) };
  }
  const width = Math.round((longEdge * (w / h)) / 8) * 8;
  return { width: Math.max(256, width), height: longEdge };
}
