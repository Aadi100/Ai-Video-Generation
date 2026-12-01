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

async function attachmentToDataUri(url: string): Promise<string> {
  const { buffer, mimeType } = await readAssetBytesForProvider(url);
  return `data:${mimeType};base64,${buffer.toString("base64")}`;
}

async function readJsonSafe(res: Response): Promise<Record<string, unknown>> {
  const text = await res.text();
  if (!text) return {};
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return { raw: text };
  }
}

function errorText(status: number, body: Record<string, unknown>, fallback: string): string {
  const errObj = body.error as Record<string, unknown> | string | undefined;
  if (typeof errObj === "string") return errObj;
  if (errObj && typeof errObj.message === "string") return errObj.message;
  if (typeof body.detail === "string") return body.detail;
  if (typeof body.message === "string") return body.message;
  return `${fallback} (${status})`;
}

// =======================
// 1. FAL.AI QUEUE API
// =======================
export async function submitFal(ctx: ProviderContext): Promise<ProviderSubmitResult> {
  if (!ctx.apiKey) throw new Error("Add your fal.ai API key in Provider Keys");
  const startUrl = ctx.plane.media.start?.[0]?.url;
  const endUrl = ctx.plane.media.end?.[0]?.url;
  const endpointId =
    startUrl && ctx.model.remoteImageToVideoModel
      ? ctx.model.remoteImageToVideoModel
      : ctx.model.remoteModel;

  const base = (ctx.baseUrl || "https://queue.fal.run").replace(/\/$/, "");
  const body: Record<string, unknown> = {
    prompt: ctx.plane.prompt,
  };

  if (ctx.plane.settings.aspectRatio) body.aspect_ratio = ctx.plane.settings.aspectRatio;
  if (ctx.plane.settings.duration) body.duration = String(ctx.plane.settings.duration);
  if (ctx.plane.settings.resolution) body.resolution = ctx.plane.settings.resolution;
  if (ctx.plane.settings.steps) body.num_inference_steps = Number(ctx.plane.settings.steps);
  if (ctx.plane.settings.guidance) body.guidance_scale = Number(ctx.plane.settings.guidance);
  if (ctx.plane.settings.cfgScale) body.cfg_scale = Number(ctx.plane.settings.cfgScale);
  if (ctx.plane.settings.outputFormat) body.output_format = ctx.plane.settings.outputFormat;
  if (ctx.plane.settings.safetyTolerance) body.safety_tolerance = ctx.plane.settings.safetyTolerance;
  if (ctx.plane.settings.style) body.style = ctx.plane.settings.style;
  if (typeof ctx.plane.settings.promptOptimizer === "boolean") {
    body.prompt_optimizer = ctx.plane.settings.promptOptimizer;
  }

  if (startUrl) {
    body.image_url = await attachmentToDataUri(startUrl);
  }
  if (endUrl) {
    body.tail_image_url = await attachmentToDataUri(endUrl);
  }

  const res = await fetch(`${base}/${endpointId}`, {
    method: "POST",
    headers: {
      Authorization: `Key ${ctx.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const data = await readJsonSafe(res);
  if (!res.ok) throw new Error(errorText(res.status, data, "fal.ai submit failed"));

  const requestId = typeof data.request_id === "string" ? data.request_id : "";
  if (!requestId) throw new Error("fal.ai response missing request_id");

  return {
    kind: "queued",
    externalRequestId: requestId,
    meta: {
      statusUrl: typeof data.status_url === "string" ? data.status_url : `${base}/${endpointId}/requests/${requestId}/status`,
      responseUrl: typeof data.response_url === "string" ? data.response_url : `${base}/${endpointId}/requests/${requestId}`,
    },
  };
}

export async function pollFal(ctx: PollContext): Promise<ProviderPollResult> {
  const statusUrl = String(ctx.meta.statusUrl || "");
  const responseUrl = String(ctx.meta.responseUrl || "");
  if (!statusUrl || !responseUrl) return { status: "failed", error: "Missing fal.ai status URL" };

  const headers = { Authorization: `Key ${ctx.apiKey}` };
  const statusRes = await fetch(statusUrl, { headers });
  const statusData = await readJsonSafe(statusRes);
  if (!statusRes.ok) {
    return { status: "failed", error: errorText(statusRes.status, statusData, "fal.ai status failed") };
  }

  const state = String(statusData.status || "").toUpperCase();
  if (state === "IN_QUEUE" || state === "IN_PROGRESS" || state === "QUEUED") {
    return { status: state === "IN_PROGRESS" ? "running" : "queued" };
  }
  if (state === "FAILED" || state === "ERROR") {
    return { status: "failed", error: errorText(500, statusData, "fal.ai generation failed") };
  }

  const resultRes = await fetch(responseUrl, { headers });
  const result = await readJsonSafe(resultRes);
  if (!resultRes.ok) {
    return { status: "failed", error: errorText(resultRes.status, result, "fal.ai result fetch failed") };
  }

  const outputs: GeneratedOutput[] = [];
  if (Array.isArray(result.images)) {
    for (const item of result.images) {
      const url = (item as Record<string, unknown>)?.url;
      if (typeof url === "string") outputs.push({ remoteUrl: url, kind: "image" });
    }
  }
  const singleImage = (result.image as Record<string, unknown> | undefined)?.url;
  if (typeof singleImage === "string") outputs.push({ remoteUrl: singleImage, kind: "image" });
  const videoUrl = (result.video as Record<string, unknown> | undefined)?.url;
  if (typeof videoUrl === "string") outputs.push({ remoteUrl: videoUrl, kind: "video" });

  if (!outputs.length) {
    return { status: "failed", error: "fal.ai completed without media output" };
  }
  return { status: "completed", outputs };
}

// =======================
// 2. REPLICATE PREDICTIONS
// =======================
export async function submitReplicate(ctx: ProviderContext): Promise<ProviderSubmitResult> {
  if (!ctx.apiKey) throw new Error("Add your Replicate API token in Provider Keys");
  const startUrl = ctx.plane.media.start?.[0]?.url;
  const modelSlug =
    startUrl && ctx.model.remoteImageToVideoModel
      ? ctx.model.remoteImageToVideoModel
      : ctx.model.remoteModel;

  const base = (ctx.baseUrl || "https://api.replicate.com/v1").replace(/\/$/, "");
  const input: Record<string, unknown> = { prompt: ctx.plane.prompt };
  if (ctx.plane.settings.aspectRatio) input.aspect_ratio = ctx.plane.settings.aspectRatio;
  if (ctx.plane.settings.outputFormat) input.output_format = ctx.plane.settings.outputFormat;
  if (typeof ctx.plane.settings.promptUpsampling === "boolean") {
    input.prompt_upsampling = ctx.plane.settings.promptUpsampling;
  }
  if (startUrl) input.image = await attachmentToDataUri(startUrl);

  const res = await fetch(`${base}/models/${modelSlug}/predictions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${ctx.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ input }),
  });
  const data = await readJsonSafe(res);
  if (!res.ok) throw new Error(errorText(res.status, data, "Replicate submit failed"));

  const id = typeof data.id === "string" ? data.id : "";
  if (!id) throw new Error("Replicate response missing prediction id");
  const urls = (data.urls as Record<string, unknown> | undefined) ?? {};
  return {
    kind: "queued",
    externalRequestId: id,
    meta: { getUrl: typeof urls.get === "string" ? urls.get : `${base}/predictions/${id}` },
  };
}

export async function pollReplicate(ctx: PollContext): Promise<ProviderPollResult> {
  const getUrl = String(ctx.meta.getUrl || `https://api.replicate.com/v1/predictions/${ctx.externalRequestId}`);
  const res = await fetch(getUrl, {
    headers: { Authorization: `Bearer ${ctx.apiKey}` },
  });
  const data = await readJsonSafe(res);
  if (!res.ok) return { status: "failed", error: errorText(res.status, data, "Replicate poll failed") };

  const status = String(data.status || "");
  if (status === "starting" || status === "processing") {
    return { status: status === "processing" ? "running" : "queued" };
  }
  if (status === "failed" || status === "canceled") {
    return { status: "failed", error: String(data.error || `Prediction ${status}`) };
  }
  if (status === "succeeded") {
    const rawOut = data.output;
    const urls = Array.isArray(rawOut)
      ? rawOut.filter((u): u is string => typeof u === "string")
      : typeof rawOut === "string"
        ? [rawOut]
        : [];
    if (!urls.length) return { status: "failed", error: "Replicate returned empty output" };
    return {
      status: "completed",
      outputs: urls.map((remoteUrl) => ({ remoteUrl, kind: ctx.model.surface })),
    };
  }
  return { status: "queued" };
}

// =======================
// 3. GOOGLE GEMINI / IMAGEN / VEO
// =======================
export async function submitGoogle(ctx: ProviderContext): Promise<ProviderSubmitResult> {
  if (!ctx.apiKey) throw new Error("Add your Google AI Studio API key in Provider Keys");
  const base = (ctx.baseUrl || "https://generativelanguage.googleapis.com/v1beta").replace(/\/$/, "");

  if (ctx.model.remoteModel.startsWith("imagen-")) {
    const count = Number(ctx.plane.settings.batchSize || 1);
    const res = await fetch(
      `${base}/models/${ctx.model.remoteModel}:predict?key=${encodeURIComponent(ctx.apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          instances: [{ prompt: ctx.plane.prompt }],
          parameters: {
            sampleCount: count,
            aspectRatio: ctx.plane.settings.aspectRatio || "1:1",
          },
        }),
      },
    );
    const data = await readJsonSafe(res);
    if (!res.ok) throw new Error(errorText(res.status, data, "Google Imagen failed"));
    const preds = Array.isArray(data.predictions) ? data.predictions : [];
    const outputs: GeneratedOutput[] = [];
    for (const p of preds) {
      const rec = p as Record<string, unknown>;
      if (typeof rec.bytesBase64Encoded === "string") {
        const mime = typeof rec.mimeType === "string" ? rec.mimeType : "image/png";
        outputs.push({ remoteUrl: `data:${mime};base64,${rec.bytesBase64Encoded}`, kind: "image" });
      }
    }
    if (!outputs.length) throw new Error("Imagen returned no images");
    return { kind: "completed", outputs };
  }

  if (ctx.model.remoteModel.startsWith("veo-")) {
    const instance: Record<string, unknown> = { prompt: ctx.plane.prompt };
    const startUrl = ctx.plane.media.start?.[0]?.url;
    if (startUrl) {
      const { buffer, mimeType } = await readAssetBytesForProvider(startUrl);
      instance.image = {
        bytesBase64Encoded: buffer.toString("base64"),
        mimeType,
      };
    }
    const res = await fetch(
      `${base}/models/${ctx.model.remoteModel}:predictLongRunning?key=${encodeURIComponent(ctx.apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          instances: [instance],
          parameters: {
            aspectRatio: ctx.plane.settings.aspectRatio || "16:9",
            durationSeconds: Number(ctx.plane.settings.duration || 5),
          },
        }),
      },
    );
    const data = await readJsonSafe(res);
    if (!res.ok) throw new Error(errorText(res.status, data, "Google Veo submit failed"));
    const opName = typeof data.name === "string" ? data.name : "";
    if (!opName) throw new Error("Veo did not return an operation name");
    return {
      kind: "queued",
      externalRequestId: opName,
      meta: { opName },
    };
  }

  // Gemini native multimodal image generation
  const parts: Array<Record<string, unknown>> = [];
  for (const att of ctx.plane.media.reference ?? []) {
    const { buffer, mimeType } = await readAssetBytesForProvider(att.url);
    parts.push({ inlineData: { mimeType, data: buffer.toString("base64") } });
  }
  parts.push({ text: ctx.plane.prompt });

  const res = await fetch(
    `${base}/models/${ctx.model.remoteModel}:generateContent?key=${encodeURIComponent(ctx.apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: {
          responseModalities: ["IMAGE", "TEXT"],
        },
      }),
    },
  );
  const data = await readJsonSafe(res);
  if (!res.ok) throw new Error(errorText(res.status, data, "Gemini image failed"));
  const candidates = Array.isArray(data.candidates) ? data.candidates : [];
  const outputs: GeneratedOutput[] = [];
  for (const cand of candidates) {
    const content = (cand as Record<string, unknown>).content as Record<string, unknown> | undefined;
    const cParts = Array.isArray(content?.parts) ? content.parts : [];
    for (const part of cParts) {
      const inline = (part as Record<string, unknown>).inlineData as Record<string, unknown> | undefined;
      if (inline && typeof inline.data === "string") {
        const mime = typeof inline.mimeType === "string" ? inline.mimeType : "image/png";
        outputs.push({ remoteUrl: `data:${mime};base64,${inline.data}`, kind: "image" });
      }
    }
  }
  if (!outputs.length) throw new Error("Gemini did not return an image");
  return { kind: "completed", outputs };
}

export async function pollGoogle(ctx: PollContext): Promise<ProviderPollResult> {
  const base = (ctx.baseUrl || "https://generativelanguage.googleapis.com/v1beta").replace(/\/$/, "");
  const opName = String(ctx.meta.opName || ctx.externalRequestId);
  const res = await fetch(`${base}/${opName}?key=${encodeURIComponent(ctx.apiKey)}`);
  const data = await readJsonSafe(res);
  if (!res.ok) return { status: "failed", error: errorText(res.status, data, "Veo status failed") };

  if (!data.done) return { status: "running" };
  if (data.error) return { status: "failed", error: errorText(500, data, "Veo generation failed") };

  const resp = data.response as Record<string, unknown> | undefined;
  const genResp = resp?.generateVideoResponse as Record<string, unknown> | undefined;
  const samples = Array.isArray(genResp?.generatedSamples) ? genResp.generatedSamples : [];
  const outputs: GeneratedOutput[] = [];
  for (const sample of samples) {
    const video = (sample as Record<string, unknown>).video as Record<string, unknown> | undefined;
    if (typeof video?.uri === "string") {
      outputs.push({
        remoteUrl: video.uri,
        kind: "video",
        headers: { "x-goog-api-key": ctx.apiKey },
      });
    }
  }
  if (!outputs.length) return { status: "failed", error: "Veo finished with no video URI" };
  return { status: "completed", outputs };
}

// =======================
// 4. RUNWARE
// =======================
export async function submitRunware(ctx: ProviderContext): Promise<ProviderSubmitResult> {
  if (!ctx.apiKey) throw new Error("Add your Runware API key in Provider Keys");
  const base = (ctx.baseUrl || "https://api.runware.ai/v1").replace(/\/$/, "");
  const dims = aspectToDimensions(String(ctx.plane.settings.aspectRatio || "1:1"), 1024);
  const count = Number(ctx.plane.settings.batchSize || 1);

  const res = await fetch(base, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${ctx.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify([
      {
        taskType: "imageInference",
        taskUUID: crypto.randomUUID(),
        positivePrompt: ctx.plane.prompt,
        model: ctx.model.remoteModel,
        width: dims.width,
        height: dims.height,
        steps: Number(ctx.plane.settings.steps || 4),
        numberResults: count,
      },
    ]),
  });
  const data = await readJsonSafe(res);
  if (!res.ok) throw new Error(errorText(res.status, data, "Runware request failed"));
  const items = Array.isArray(data.data) ? data.data : [];
  const outputs: GeneratedOutput[] = [];
  for (const item of items) {
    const url = (item as Record<string, unknown>).imageURL;
    if (typeof url === "string") outputs.push({ remoteUrl: url, kind: "image" });
  }
  if (!outputs.length) throw new Error("Runware returned no imageURL");
  return { kind: "completed", outputs };
}

// =======================
// 5. OPENAI (GPT Image & Sora)
// =======================
export async function submitOpenAI(ctx: ProviderContext): Promise<ProviderSubmitResult> {
  if (!ctx.apiKey) throw new Error("Add your OpenAI API key in Provider Keys");
  const base = (ctx.baseUrl || "https://api.openai.com/v1").replace(/\/$/, "");

  if (ctx.model.surface === "video") {
    const aspect = String(ctx.plane.settings.aspectRatio || "16:9");
    const size = aspect === "9:16" ? "720x1280" : aspect === "1:1" ? "1024x1024" : "1280x720";
    const res = await fetch(`${base}/videos`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${ctx.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: ctx.model.remoteModel,
        prompt: ctx.plane.prompt,
        size,
        seconds: String(ctx.plane.settings.duration || "4"),
      }),
    });
    const data = await readJsonSafe(res);
    if (!res.ok) throw new Error(errorText(res.status, data, "OpenAI Sora submit failed"));
    const id = typeof data.id === "string" ? data.id : "";
    if (!id) throw new Error("OpenAI Sora response missing id");
    return { kind: "queued", externalRequestId: id, meta: { base } };
  }

  const aspect = String(ctx.plane.settings.aspectRatio || "1:1");
  const size = aspect === "16:9" ? "1536x1024" : aspect === "9:16" ? "1024x1536" : "1024x1024";
  const count = Number(ctx.plane.settings.batchSize || 1);

  const res = await fetch(`${base}/images/generations`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${ctx.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: ctx.model.remoteModel,
      prompt: ctx.plane.prompt,
      n: count,
      size,
      quality: String(ctx.plane.settings.quality || "medium"),
    }),
  });
  const data = await readJsonSafe(res);
  if (!res.ok) throw new Error(errorText(res.status, data, "OpenAI image failed"));
  const items = Array.isArray(data.data) ? data.data : [];
  const outputs: GeneratedOutput[] = [];
  for (const item of items) {
    const rec = item as Record<string, unknown>;
    if (typeof rec.url === "string") {
      outputs.push({ remoteUrl: rec.url, kind: "image" });
    } else if (typeof rec.b64_json === "string") {
      outputs.push({ remoteUrl: `data:image/png;base64,${rec.b64_json}`, kind: "image" });
    }
  }
  if (!outputs.length) throw new Error("OpenAI returned no images");
  return { kind: "completed", outputs };
}

export async function pollOpenAI(ctx: PollContext): Promise<ProviderPollResult> {
  const base = (ctx.baseUrl || "https://api.openai.com/v1").replace(/\/$/, "");
  const res = await fetch(`${base}/videos/${encodeURIComponent(ctx.externalRequestId)}`, {
    headers: { Authorization: `Bearer ${ctx.apiKey}` },
  });
  const data = await readJsonSafe(res);
  if (!res.ok) return { status: "failed", error: errorText(res.status, data, "OpenAI video poll failed") };
  const status = String(data.status || "");
  if (status === "queued" || status === "in_progress") {
    return { status: status === "in_progress" ? "running" : "queued" };
  }
  if (status === "failed") {
    return { status: "failed", error: errorText(500, data, "OpenAI video failed") };
  }
  if (status === "completed") {
    return {
      status: "completed",
      outputs: [
        {
          remoteUrl: `${base}/videos/${encodeURIComponent(ctx.externalRequestId)}/content`,
          kind: "video",
          headers: { Authorization: `Bearer ${ctx.apiKey}` },
        },
      ],
    };
  }
  return { status: "queued" };
}
