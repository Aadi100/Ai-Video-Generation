import type { ModelEntry, SettingSpec } from "./types";

const ASPECT_COMMON = ["1:1", "16:9", "9:16", "4:3", "3:4", "21:9"] as const;
const VIDEO_ASPECT = ["16:9", "9:16", "1:1"] as const;

export const MODEL_CATALOG: readonly ModelEntry[] = [
  // ========================
  // LOCAL GPU / COMFYUI
  // ========================
  {
    id: "comfyui-image",
    provider: "comfyui",
    providerLabel: "ComfyUI",
    surface: "image",
    label: "ComfyUI Image (Local GPU)",
    description: "Run txt2img or img2img on your own GPU via ComfyUI API (supports custom workflow JSON).",
    remoteModel: "comfyui/image",
    roles: {
      start: { kind: "image", label: "Init image", max: 1 },
    },
    settings: {
      aspectRatio: { type: "enum", label: "Aspect", values: ASPECT_COMMON, default: "1:1" },
      steps: { type: "number", label: "Steps", min: 1, max: 60, step: 1, default: 20 },
      cfg: { type: "number", label: "CFG", min: 1, max: 15, step: 0.5, default: 7 },
      checkpoint: {
        type: "string",
        label: "Checkpoint",
        placeholder: "v1-5-pruned-emaonly.safetensors",
        default: "v1-5-pruned-emaonly.safetensors",
      },
      negativePrompt: {
        type: "string",
        label: "Negative",
        placeholder: "blurry, watermark, low quality",
        default: "blurry, low quality, watermark",
      },
      workflowJson: {
        type: "string",
        label: "Custom workflow JSON (optional)",
        placeholder: "Leave blank for built-in KSampler workflow; supports {{PROMPT}} token",
        default: "",
        multiline: true,
      },
    },
  },
  {
    id: "comfyui-video",
    provider: "comfyui",
    providerLabel: "ComfyUI",
    surface: "video",
    label: "ComfyUI Video Workflow (Local GPU)",
    description: "Execute your local ComfyUI video workflow (Wan, AnimateDiff, LTX, SVD) and save output locally.",
    remoteModel: "comfyui/video",
    roles: {
      start: { kind: "image", label: "Start frame", max: 1 },
    },
    settings: {
      workflowJson: {
        type: "string",
        label: "Workflow API JSON",
        placeholder: "Paste ComfyUI API-format JSON (use {{PROMPT}} and {{IMAGE_NAME}} placeholders)",
        default: "",
        multiline: true,
      },
    },
  },
  {
    id: "local-image-rest",
    provider: "local_api",
    providerLabel: "Local REST",
    surface: "image",
    label: "Local GPU Image Server",
    description: "OpenAI-compatible /v1/images/generations endpoint on your own machine or LAN GPU.",
    remoteModel: "local-image",
    roles: {},
    settings: {
      aspectRatio: { type: "enum", label: "Aspect", values: ["1:1", "16:9", "9:16"], default: "1:1" },
      modelName: { type: "string", label: "Model ID", placeholder: "flux-schnell", default: "flux-schnell" },
    },
  },
  {
    id: "local-video-rest",
    provider: "local_api",
    providerLabel: "Local REST",
    surface: "video",
    label: "Local GPU Video Server",
    description: "Custom local /generate + /requests/{id}/status endpoint for self-hosted video workers.",
    remoteModel: "local-video",
    roles: {
      start: { kind: "image", label: "Start frame", max: 1 },
    },
    settings: {
      aspectRatio: { type: "enum", label: "Aspect", values: VIDEO_ASPECT, default: "16:9" },
      duration: { type: "enum", label: "Duration", values: ["4", "5", "8"], default: "5" },
      modelName: { type: "string", label: "Model ID", placeholder: "wan-2.2", default: "wan-2.2" },
    },
  },

  // ========================
  // FAL.AI (Queue API)
  // ========================
  {
    id: "fal-flux-pro",
    provider: "fal",
    providerLabel: "fal.ai",
    surface: "image",
    label: "Flux 1.1 Pro",
    description: "High-detail photorealistic & artistic image synthesis via fal.ai queue.",
    remoteModel: "fal-ai/flux-pro/v1.1",
    roles: {},
    supportsBatch: true,
    settings: {
      aspectRatio: { type: "enum", label: "Aspect", values: ASPECT_COMMON, default: "1:1" },
      safetyTolerance: { type: "enum", label: "Safety", values: ["2", "4", "6"], default: "2" },
      outputFormat: { type: "enum", label: "Format", values: ["jpeg", "png"], default: "png" },
    },
  },
  {
    id: "fal-flux-dev",
    provider: "fal",
    providerLabel: "fal.ai",
    surface: "image",
    label: "Flux Dev (fal.ai)",
    description: "Fast open-weights Flux Dev with text-to-image and image-to-image support.",
    remoteModel: "fal-ai/flux/dev",
    remoteImageToVideoModel: "fal-ai/flux/dev/image-to-image",
    roles: {
      start: { kind: "image", label: "Reference", max: 1 },
    },
    supportsBatch: true,
    settings: {
      aspectRatio: { type: "enum", label: "Aspect", values: ASPECT_COMMON, default: "1:1" },
      steps: { type: "number", label: "Steps", min: 10, max: 50, step: 1, default: 28 },
      guidance: { type: "number", label: "Guidance", min: 1, max: 10, step: 0.5, default: 3.5 },
    },
  },
  {
    id: "fal-ideogram-v3",
    provider: "fal",
    providerLabel: "fal.ai",
    surface: "image",
    label: "Ideogram v3",
    description: "Crisp typography, graphic design, and realistic scenes on fal.ai.",
    remoteModel: "fal-ai/ideogram/v3",
    roles: {},
    settings: {
      aspectRatio: { type: "enum", label: "Aspect", values: ASPECT_COMMON, default: "1:1" },
      style: { type: "enum", label: "Style", values: ["AUTO", "GENERAL", "REALISTIC", "DESIGN"], default: "AUTO" },
    },
  },
  {
    id: "fal-recraft-v3",
    provider: "fal",
    providerLabel: "fal.ai",
    surface: "image",
    label: "Recraft v3",
    description: "Design-grade illustration, vector aesthetics, and photography.",
    remoteModel: "fal-ai/recraft/v3/text-to-image",
    roles: {},
    settings: {
      aspectRatio: { type: "enum", label: "Aspect", values: ASPECT_COMMON, default: "1:1" },
      style: {
        type: "enum",
        label: "Style",
        values: ["realistic_image", "digital_illustration", "vector_illustration"],
        default: "realistic_image",
      },
    },
  },
  {
    id: "fal-kling-video",
    provider: "fal",
    providerLabel: "fal.ai",
    surface: "video",
    label: "Kling 2.1 Pro",
    description: "Cinematic text-to-video & image-to-video via fal.ai queue.",
    remoteModel: "fal-ai/kling-video/v2.1/master/text-to-video",
    remoteImageToVideoModel: "fal-ai/kling-video/v2.1/pro/image-to-video",
    roles: {
      start: { kind: "image", label: "Start frame", max: 1 },
      end: { kind: "image", label: "End frame", max: 1 },
    },
    settings: {
      aspectRatio: { type: "enum", label: "Aspect", values: VIDEO_ASPECT, default: "16:9" },
      duration: { type: "enum", label: "Duration", values: ["5", "10"], default: "5" },
      cfgScale: { type: "number", label: "CFG", min: 0.1, max: 1, step: 0.1, default: 0.5 },
    },
  },
  {
    id: "fal-wan-video",
    provider: "fal",
    providerLabel: "fal.ai",
    surface: "video",
    label: "Wan 2.2 (fal.ai)",
    description: "High-motion Wan 2.2 video synthesis from prompt or start frame.",
    remoteModel: "fal-ai/wan/v2.2-a14b/text-to-video",
    remoteImageToVideoModel: "fal-ai/wan/v2.2-a14b/image-to-video",
    roles: {
      start: { kind: "image", label: "Start frame", max: 1 },
    },
    settings: {
      aspectRatio: { type: "enum", label: "Aspect", values: VIDEO_ASPECT, default: "16:9" },
      resolution: { type: "enum", label: "Resolution", values: ["480p", "720p"], default: "720p" },
    },
  },
  {
    id: "fal-seedance",
    provider: "fal",
    providerLabel: "fal.ai",
    surface: "video",
    label: "Seedance 1.0 Pro",
    description: "ByteDance Seedance multi-shot video generation on fal.ai.",
    remoteModel: "fal-ai/bytedance/seedance/v1/pro/text-to-video",
    remoteImageToVideoModel: "fal-ai/bytedance/seedance/v1/pro/image-to-video",
    roles: {
      start: { kind: "image", label: "Start frame", max: 1 },
    },
    settings: {
      aspectRatio: { type: "enum", label: "Aspect", values: VIDEO_ASPECT, default: "16:9" },
      resolution: { type: "enum", label: "Resolution", values: ["480p", "720p", "1080p"], default: "720p" },
      duration: { type: "enum", label: "Duration", values: ["5", "10"], default: "5" },
    },
  },
  {
    id: "fal-minimax-hailuo",
    provider: "fal",
    providerLabel: "fal.ai",
    surface: "video",
    label: "MiniMax Hailuo 02",
    description: "Expressive character motion and camera dynamics on fal.ai.",
    remoteModel: "fal-ai/minimax/hailuo-02/standard/text-to-video",
    remoteImageToVideoModel: "fal-ai/minimax/hailuo-02/standard/image-to-video",
    roles: {
      start: { kind: "image", label: "Start frame", max: 1 },
    },
    settings: {
      duration: { type: "enum", label: "Duration", values: ["6", "10"], default: "6" },
      promptOptimizer: { type: "boolean", label: "Optimize prompt", default: true },
    },
  },
  {
    id: "fal-ltx-video",
    provider: "fal",
    providerLabel: "fal.ai",
    surface: "video",
    label: "LTX Video (fal.ai)",
    description: "Rapid video generation with Lightricks LTX Video.",
    remoteModel: "fal-ai/ltx-video",
    remoteImageToVideoModel: "fal-ai/ltx-video/image-to-video",
    roles: {
      start: { kind: "image", label: "Start frame", max: 1 },
    },
    settings: {
      aspectRatio: { type: "enum", label: "Aspect", values: VIDEO_ASPECT, default: "16:9" },
    },
  },

  // ========================
  // REPLICATE
  // ========================
  {
    id: "replicate-flux-pro",
    provider: "replicate",
    providerLabel: "Replicate",
    surface: "image",
    label: "Flux 1.1 Pro (Replicate)",
    description: "Flux 1.1 Pro hosted via Replicate Predictions API.",
    remoteModel: "black-forest-labs/flux-1.1-pro",
    roles: {},
    settings: {
      aspectRatio: { type: "enum", label: "Aspect", values: ASPECT_COMMON, default: "1:1" },
      outputFormat: { type: "enum", label: "Format", values: ["webp", "jpg", "png"], default: "png" },
      promptUpsampling: { type: "boolean", label: "Upsample prompt", default: true },
    },
  },
  {
    id: "replicate-wan-video",
    provider: "replicate",
    providerLabel: "Replicate",
    surface: "video",
    label: "Wan 2.1 (Replicate)",
    description: "Alibaba Wan 2.1 video generation via Replicate.",
    remoteModel: "wavespeedai/wan-2.1-t2v-480p",
    remoteImageToVideoModel: "wavespeedai/wan-2.1-i2v-480p",
    roles: {
      start: { kind: "image", label: "Start frame", max: 1 },
    },
    settings: {
      aspectRatio: { type: "enum", label: "Aspect", values: ["16:9", "9:16"], default: "16:9" },
    },
  },

  // ========================
  // GOOGLE GEMINI / IMAGEN / VEO
  // ========================
  {
    id: "google-imagen-3",
    provider: "google",
    providerLabel: "Google AI",
    surface: "image",
    label: "Imagen 3",
    description: "Google Imagen 3 photorealistic generation via Gemini API.",
    remoteModel: "imagen-3.0-generate-002",
    roles: {},
    supportsBatch: true,
    settings: {
      aspectRatio: { type: "enum", label: "Aspect", values: ["1:1", "16:9", "9:16", "4:3", "3:4"], default: "1:1" },
      batchSize: { type: "enum", label: "Count", values: ["1", "2", "4"], default: "1" },
    },
  },
  {
    id: "google-gemini-image",
    provider: "google",
    providerLabel: "Google AI",
    surface: "image",
    label: "Gemini Image Gen",
    description: "Multimodal image creation & editing with Gemini 2.0/2.5 Flash Image.",
    remoteModel: "gemini-2.5-flash-image",
    roles: {
      reference: { kind: "image", label: "Reference", max: 4 },
    },
    settings: {
      aspectRatio: { type: "enum", label: "Aspect", values: ["1:1", "16:9", "9:16", "4:3", "3:4"], default: "1:1" },
    },
  },
  {
    id: "google-veo-2",
    provider: "google",
    providerLabel: "Google AI",
    surface: "video",
    label: "Veo 2",
    description: "Google Veo 2 high-fidelity video generation via long-running Gemini operation.",
    remoteModel: "veo-2.0-generate-001",
    roles: {
      start: { kind: "image", label: "Start frame", max: 1 },
    },
    settings: {
      aspectRatio: { type: "enum", label: "Aspect", values: ["16:9", "9:16"], default: "16:9" },
      duration: { type: "enum", label: "Duration", values: ["5", "8"], default: "5" },
    },
  },

  // ========================
  // RUNWARE
  // ========================
  {
    id: "runware-flux",
    provider: "runware",
    providerLabel: "Runware",
    surface: "image",
    label: "Runware Flux.1 Schnell",
    description: "Sub-second Flux image generation via Runware REST API.",
    remoteModel: "runware:100@1",
    roles: {},
    supportsBatch: true,
    settings: {
      aspectRatio: { type: "enum", label: "Aspect", values: ["1:1", "16:9", "9:16", "4:3", "3:4"], default: "1:1" },
      steps: { type: "number", label: "Steps", min: 1, max: 20, step: 1, default: 4 },
      batchSize: { type: "enum", label: "Count", values: ["1", "2", "4"], default: "1" },
    },
  },

  // ========================
  // OPENAI
  // ========================
  {
    id: "openai-gpt-image-1",
    provider: "openai",
    providerLabel: "OpenAI",
    surface: "image",
    label: "GPT Image 1",
    description: "OpenAI's flagship multimodal image generator & editor.",
    remoteModel: "gpt-image-1",
    roles: {
      reference: { kind: "image", label: "Edit / Ref", max: 4 },
    },
    supportsBatch: true,
    settings: {
      aspectRatio: { type: "enum", label: "Aspect", values: ["1:1", "16:9", "9:16"], default: "1:1" },
      quality: { type: "enum", label: "Quality", values: ["low", "medium", "high"], default: "medium" },
      batchSize: { type: "enum", label: "Count", values: ["1", "2", "4"], default: "1" },
    },
  },
  {
    id: "openai-sora-2",
    provider: "openai",
    providerLabel: "OpenAI",
    surface: "video",
    label: "Sora 2",
    description: "OpenAI Sora 2 video generation via /v1/videos.",
    remoteModel: "sora-2",
    roles: {
      start: { kind: "image", label: "Start frame", max: 1 },
    },
    settings: {
      aspectRatio: { type: "enum", label: "Aspect", values: ["16:9", "9:16", "1:1"], default: "16:9" },
      duration: { type: "enum", label: "Duration", values: ["4", "8", "12"], default: "4" },
    },
  },
];

export function getModelById(id: string): ModelEntry {
  const found = MODEL_CATALOG.find((m) => m.id === id);
  if (!found) throw new Error(`Unknown model: ${id}`);
  return found;
}

export function resolveModelSettings(
  model: ModelEntry,
  input: Record<string, unknown>,
): Record<string, string | number | boolean> {
  const resolved: Record<string, string | number | boolean> = {};
  for (const [key, spec] of Object.entries(model.settings)) {
    const raw = input[key];
    resolved[key] = sanitizeSetting(spec, raw);
  }
  return resolved;
}

function sanitizeSetting(spec: SettingSpec, raw: unknown): string | number | boolean {
  if (spec.type === "enum") {
    return typeof raw === "string" && spec.values.includes(raw) ? raw : spec.default;
  }
  if (spec.type === "number") {
    const n = typeof raw === "number" ? raw : Number(raw);
    if (!Number.isFinite(n)) return spec.default;
    return Math.min(spec.max, Math.max(spec.min, n));
  }
  if (spec.type === "boolean") {
    return typeof raw === "boolean" ? raw : spec.default;
  }
  return typeof raw === "string" ? raw : spec.default;
}
