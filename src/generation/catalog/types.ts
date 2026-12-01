import type { ProviderId } from "@/server/auth";

export type Surface = "image" | "video";
export type MediaRole = "start" | "end" | "reference" | "video" | "audio";

export type SettingSpec =
  | {
      type: "enum";
      label: string;
      values: readonly string[];
      default: string;
    }
  | {
      type: "number";
      label: string;
      min: number;
      max: number;
      step: number;
      default: number;
    }
  | {
      type: "boolean";
      label: string;
      default: boolean;
    }
  | {
      type: "string";
      label: string;
      placeholder?: string;
      default: string;
      multiline?: boolean;
    };

export type RoleSpec = {
  kind: "image" | "video" | "audio";
  label: string;
  max: number;
};

export type ModelEntry = {
  id: string;
  provider: ProviderId;
  providerLabel: string;
  surface: Surface;
  label: string;
  description: string;
  remoteModel: string;
  remoteImageToVideoModel?: string;
  roles: Partial<Record<MediaRole, RoleSpec>>;
  settings: Record<string, SettingSpec>;
  supportsBatch?: boolean;
};

export type MediaAttachment = {
  id: string;
  url: string;
  kind: "image" | "video" | "audio";
  fileName: string;
};

export type GenerationPlane = {
  model: string;
  prompt: string;
  media: Partial<Record<MediaRole, MediaAttachment[]>>;
  settings: Record<string, string | number | boolean>;
};

export const PROVIDER_META: Record<
  ProviderId,
  {
    label: string;
    category: "third-party" | "local";
    placeholder: string;
    defaultBaseUrl?: string;
    needsApiKey: boolean;
    needsBaseUrl: boolean;
    helpText: string;
  }
> = {
  fal: {
    label: "fal.ai",
    category: "third-party",
    placeholder: "fal_key_id:fal_key_secret (or FAL_KEY)",
    defaultBaseUrl: "https://queue.fal.run",
    needsApiKey: true,
    needsBaseUrl: false,
    helpText: "Uses fal.ai Queue API (request_id + status polling).",
  },
  replicate: {
    label: "Replicate",
    category: "third-party",
    placeholder: "r8_...",
    defaultBaseUrl: "https://api.replicate.com/v1",
    needsApiKey: true,
    needsBaseUrl: false,
    helpText: "Uses Replicate Predictions API.",
  },
  google: {
    label: "Google Gemini / Imagen / Veo",
    category: "third-party",
    placeholder: "AIza...",
    defaultBaseUrl: "https://generativelanguage.googleapis.com/v1beta",
    needsApiKey: true,
    needsBaseUrl: false,
    helpText: "Supports Imagen 3, Gemini image generation, and Veo 2.",
  },
  runware: {
    label: "Runware",
    category: "third-party",
    placeholder: "Runware API Key",
    defaultBaseUrl: "https://api.runware.ai/v1",
    needsApiKey: true,
    needsBaseUrl: false,
    helpText: "Ultra-fast Flux / SDXL generation via Runware REST API.",
  },
  openai: {
    label: "OpenAI",
    category: "third-party",
    placeholder: "sk-...",
    defaultBaseUrl: "https://api.openai.com/v1",
    needsApiKey: true,
    needsBaseUrl: false,
    helpText: "Supports GPT Image 1, DALL-E 3, and Sora 2.",
  },
  comfyui: {
    label: "ComfyUI (Local GPU)",
    category: "local",
    placeholder: "Optional Bearer token",
    defaultBaseUrl: "http://127.0.0.1:8188",
    needsApiKey: false,
    needsBaseUrl: true,
    helpText: "Connects directly to your local ComfyUI /prompt & /history API.",
  },
  local_api: {
    label: "Local GPU Server (REST)",
    category: "local",
    placeholder: "Optional API token",
    defaultBaseUrl: "http://127.0.0.1:8000",
    needsApiKey: false,
    needsBaseUrl: true,
    helpText: "Connects to any OpenAI-compatible or custom /generate local server.",
  },
};
