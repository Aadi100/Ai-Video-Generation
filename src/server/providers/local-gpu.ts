import crypto from "node:crypto";
import { readAssetBytesForProvider } from "../storage";
import {
  aspectToDimensions,
  type GeneratedOutput,
  type PollContext,
  type ProviderContext,
  type ProviderPollResult,
  type ProviderSubmitResult,
} from "./types";

function authHeaders(apiKey: string): Record<string, string> {
  return apiKey ? { Authorization: `Bearer ${apiKey}` } : {};
}

async function uploadToComfyUi(
  baseUrl: string,
  localUrl: string,
  apiKey: string,
): Promise<string> {
  const { buffer, mimeType, fileName } = await readAssetBytesForProvider(localUrl);
  const form = new FormData();
  form.append("image", new Blob([new Uint8Array(buffer)], { type: mimeType }), fileName);
  form.append("overwrite", "true");

  const res = await fetch(`${baseUrl}/upload/image`, {
    method: "POST",
    headers: authHeaders(apiKey),
    body: form,
  });
  if (!res.ok) {
    throw new Error(`ComfyUI image upload failed (${res.status})`);
  }
  const data = (await res.json()) as { name?: string };
  if (!data.name) throw new Error("ComfyUI upload did not return filename");
  return data.name;
}

function buildDefaultComfyImageWorkflow(opts: {
  prompt: string;
  negative: string;
  checkpoint: string;
  steps: number;
  cfg: number;
  width: number;
  height: number;
  seed: number;
  uploadedImageName?: string;
}): Record<string, unknown> {
  if (opts.uploadedImageName) {
    return {
      "4": {
        class_type: "CheckpointLoaderSimple",
        inputs: { ckpt_name: opts.checkpoint },
      },
      "6": {
        class_type: "CLIPTextEncode",
        inputs: { text: opts.prompt, clip: ["4", 1] },
      },
      "7": {
        class_type: "CLIPTextEncode",
        inputs: { text: opts.negative, clip: ["4", 1] },
      },
      "10": {
        class_type: "LoadImage",
        inputs: { image: opts.uploadedImageName },
      },
      "11": {
        class_type: "VAEEncode",
        inputs: { pixels: ["10", 0], vae: ["4", 2] },
      },
      "3": {
        class_type: "KSampler",
        inputs: {
          seed: opts.seed,
          steps: opts.steps,
          cfg: opts.cfg,
          sampler_name: "euler",
          scheduler: "normal",
          denoise: 0.65,
          model: ["4", 0],
          positive: ["6", 0],
          negative: ["7", 0],
          latent_image: ["11", 0],
        },
      },
      "8": {
        class_type: "VAEDecode",
        inputs: { samples: ["3", 0], vae: ["4", 2] },
      },
      "9": {
        class_type: "SaveImage",
        inputs: { filename_prefix: "aether_studio", images: ["8", 0] },
      },
    };
  }

  return {
    "3": {
      class_type: "KSampler",
      inputs: {
        seed: opts.seed,
        steps: opts.steps,
        cfg: opts.cfg,
        sampler_name: "euler",
        scheduler: "normal",
        denoise: 1,
        model: ["4", 0],
        positive: ["6", 0],
        negative: ["7", 0],
        latent_image: ["5", 0],
      },
    },
    "4": {
      class_type: "CheckpointLoaderSimple",
      inputs: { ckpt_name: opts.checkpoint },
    },
    "5": {
      class_type: "EmptyLatentImage",
      inputs: { width: opts.width, height: opts.height, batch_size: 1 },
    },
    "6": {
      class_type: "CLIPTextEncode",
      inputs: { text: opts.prompt, clip: ["4", 1] },
    },
    "7": {
      class_type: "CLIPTextEncode",
      inputs: { text: opts.negative, clip: ["4", 1] },
    },
    "8": {
      class_type: "VAEDecode",
      inputs: { samples: ["3", 0], vae: ["4", 2] },
    },
    "9": {
      class_type: "SaveImage",
      inputs: { filename_prefix: "aether_studio", images: ["8", 0] },
    },
  };
}

export async function submitComfyUi(ctx: ProviderContext): Promise<ProviderSubmitResult> {
  const base = (ctx.baseUrl || process.env.COMFYUI_BASE_URL || "http://127.0.0.1:8188").replace(/\/$/, "");
  const startUrl = ctx.plane.media.start?.[0]?.url;
  const uploadedName = startUrl ? await uploadToComfyUi(base, startUrl, ctx.apiKey) : undefined;

  const customRaw = String(ctx.plane.settings.workflowJson || "").trim();
  let workflow: Record<string, unknown>;

  if (customRaw) {
    const interpolated = customRaw
      .replace(/\{\{PROMPT\}\}/g, JSON.stringify(ctx.plane.prompt).slice(1, -1))
      .replace(/\{\{IMAGE_NAME\}\}/g, uploadedName ?? "");
    workflow = JSON.parse(interpolated) as Record<string, unknown>;
  } else {
    if (ctx.model.surface === "video") {
      throw new Error("Paste your ComfyUI API-format video workflow JSON in the model settings");
    }
    const dims = aspectToDimensions(String(ctx.plane.settings.aspectRatio || "1:1"), 768);
    workflow = buildDefaultComfyImageWorkflow({
      prompt: ctx.plane.prompt,
      negative: String(ctx.plane.settings.negativePrompt || ""),
      checkpoint: String(ctx.plane.settings.checkpoint || "v1-5-pruned-emaonly.safetensors"),
      steps: Number(ctx.plane.settings.steps || 20),
      cfg: Number(ctx.plane.settings.cfg || 7),
      width: dims.width,
      height: dims.height,
      seed: Math.floor(Math.random() * 1_000_000_000),
      uploadedImageName: uploadedName,
    });
  }

  const clientId = crypto.randomUUID();
  const res = await fetch(`${base}/prompt`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(ctx.apiKey),
    },
    body: JSON.stringify({ prompt: workflow, client_id: clientId }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`ComfyUI /prompt error (${res.status}): ${errText.slice(0, 200)}`);
  }
  const data = (await res.json()) as { prompt_id?: string };
  if (!data.prompt_id) throw new Error("ComfyUI did not return prompt_id");

  return {
    kind: "queued",
    externalRequestId: data.prompt_id,
    meta: { base },
  };
}

export async function pollComfyUi(ctx: PollContext): Promise<ProviderPollResult> {
  const base = (ctx.baseUrl || String(ctx.meta.base || "") || "http://127.0.0.1:8188").replace(/\/$/, "");
  const res = await fetch(`${base}/history/${encodeURIComponent(ctx.externalRequestId)}`, {
    headers: authHeaders(ctx.apiKey),
  });
  if (!res.ok) {
    return { status: "failed", error: `ComfyUI history check failed (${res.status})` };
  }
  const data = (await res.json()) as Record<string, unknown>;
  const entry = data[ctx.externalRequestId] as Record<string, unknown> | undefined;
  if (!entry) return { status: "running" };

  const statusObj = entry.status as Record<string, unknown> | undefined;
  if (statusObj?.status_str === "error") {
    return { status: "failed", error: "ComfyUI workflow execution failed" };
  }

  const outputsNode = (entry.outputs as Record<string, Record<string, unknown>> | undefined) ?? {};
  const outputs: GeneratedOutput[] = [];
  for (const nodeOut of Object.values(outputsNode)) {
    const items = [
      ...(Array.isArray(nodeOut.images) ? nodeOut.images.map((x) => ({ item: x, kind: "image" as const })) : []),
      ...(Array.isArray(nodeOut.gifs) ? nodeOut.gifs.map((x) => ({ item: x, kind: "video" as const })) : []),
      ...(Array.isArray(nodeOut.videos) ? nodeOut.videos.map((x) => ({ item: x, kind: "video" as const })) : []),
    ];
    for (const { item, kind } of items) {
      const rec = item as Record<string, unknown>;
      if (typeof rec.filename === "string") {
        const params = new URLSearchParams({
          filename: rec.filename,
          subfolder: typeof rec.subfolder === "string" ? rec.subfolder : "",
          type: typeof rec.type === "string" ? rec.type : "output",
        });
        const actualKind = rec.filename.endsWith(".mp4") || rec.filename.endsWith(".webm") ? "video" : kind;
        outputs.push({
          remoteUrl: `${base}/view?${params.toString()}`,
          kind: actualKind,
          headers: authHeaders(ctx.apiKey),
        });
      }
    }
  }

  if (!outputs.length) return { status: "running" };
  return { status: "completed", outputs };
}

export async function submitLocalRest(ctx: ProviderContext): Promise<ProviderSubmitResult> {
  const base = (ctx.baseUrl || process.env.LOCAL_SERVER_BASE_URL || "http://127.0.0.1:8000").replace(/\/$/, "");
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...authHeaders(ctx.apiKey),
  };

  if (ctx.model.surface === "image") {
    const dims = aspectToDimensions(String(ctx.plane.settings.aspectRatio || "1:1"), 1024);
    const res = await fetch(`${base}/v1/images/generations`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model: String(ctx.plane.settings.modelName || ctx.model.remoteModel),
        prompt: ctx.plane.prompt,
        size: `${dims.width}x${dims.height}`,
        n: 1,
      }),
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Local GPU server error (${res.status}): ${text.slice(0, 200)}`);
    }
    const data = (await res.json()) as { data?: Array<{ url?: string; b64_json?: string }> };
    const outputs: GeneratedOutput[] = [];
    for (const item of data.data ?? []) {
      if (item.url) outputs.push({ remoteUrl: item.url, kind: "image", headers: authHeaders(ctx.apiKey) });
      else if (item.b64_json) {
        outputs.push({ remoteUrl: `data:image/png;base64,${item.b64_json}`, kind: "image" });
      }
    }
    if (!outputs.length) throw new Error("Local server returned no image data");
    return { kind: "completed", outputs };
  }

  const res = await fetch(`${base}/generate`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      model: String(ctx.plane.settings.modelName || ctx.model.remoteModel),
      prompt: ctx.plane.prompt,
      aspect_ratio: ctx.plane.settings.aspectRatio,
      duration: ctx.plane.settings.duration,
      image_url: ctx.plane.media.start?.[0]?.url,
    }),
  });
  if (!res.ok) throw new Error(`Local video server error (${res.status})`);
  const data = (await res.json()) as { request_id?: string; url?: string };
  if (data.url) {
    return {
      kind: "completed",
      outputs: [{ remoteUrl: data.url, kind: "video", headers: authHeaders(ctx.apiKey) }],
    };
  }
  if (!data.request_id) throw new Error("Local video server response missing request_id or url");
  return { kind: "queued", externalRequestId: data.request_id, meta: { base } };
}

export async function pollLocalRest(ctx: PollContext): Promise<ProviderPollResult> {
  const base = (ctx.baseUrl || String(ctx.meta.base || "") || "http://127.0.0.1:8000").replace(/\/$/, "");
  const res = await fetch(`${base}/requests/${encodeURIComponent(ctx.externalRequestId)}/status`, {
    headers: authHeaders(ctx.apiKey),
  });
  if (!res.ok) return { status: "failed", error: `Local server poll failed (${res.status})` };
  const data = (await res.json()) as {
    status?: string;
    video?: { url?: string };
    images?: Array<{ url?: string }>;
    error?: string;
  };
  if (data.status === "failed") return { status: "failed", error: data.error || "Local job failed" };
  if (data.video?.url) {
    return {
      status: "completed",
      outputs: [{ remoteUrl: data.video.url, kind: "video", headers: authHeaders(ctx.apiKey) }],
    };
  }
  if (data.images?.length) {
    return {
      status: "completed",
      outputs: data.images
        .filter((i): i is { url: string } => Boolean(i.url))
        .map((i) => ({ remoteUrl: i.url, kind: "image" as const, headers: authHeaders(ctx.apiKey) })),
    };
  }
  return { status: "running" };
}
