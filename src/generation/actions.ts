"use server";

import crypto from "node:crypto";
import { getModelById, resolveModelSettings } from "@/generation/catalog";
import type { GenerationPlane, MediaAttachment, MediaRole, Surface } from "@/generation/catalog/types";
import {
  deleteProviderCredential,
  getCurrentUser,
  listProviderCredentials,
  loginUser,
  logoutUser,
  registerUser,
  requireUser,
  resolveProviderCredential,
  saveProviderCredential,
  type AuthUser,
  type ProviderCredentialRecord,
  type ProviderId,
} from "@/server/auth";
import { getCollections, type GenerationDoc } from "@/server/db";
import { pollWithProvider, submitWithProvider } from "@/server/providers";
import { saveRemoteUrlToLocal } from "@/server/storage";

export type GenerationOutputItem = {
  url: string;
  kind: "image" | "video";
};

export type GenerationRecord = {
  id: string;
  provider: ProviderId;
  modelId: string;
  modelLabel: string;
  surface: Surface;
  prompt: string;
  settings: Record<string, string | number | boolean>;
  mediaInputs: Partial<Record<MediaRole, MediaAttachment[]>>;
  status: "queued" | "running" | "completed" | "failed";
  outputs: GenerationOutputItem[];
  errorMessage: string | null;
  isFavorite: boolean;
  createdAt: string;
  completedAt: string | null;
};

export type SessionState = {
  user: AuthUser | null;
  credentials: ProviderCredentialRecord[];
};

export async function getSessionStateAction(): Promise<SessionState> {
  const user = await getCurrentUser();
  if (!user) return { user: null, credentials: [] };
  const credentials = await listProviderCredentials(user.id);
  return { user, credentials };
}

export async function registerAction(input: {
  email: string;
  displayName: string;
  password: string;
}): Promise<SessionState> {
  const user = await registerUser(input);
  const credentials = await listProviderCredentials(user.id);
  return { user, credentials };
}

export async function loginAction(input: {
  email: string;
  password: string;
}): Promise<SessionState> {
  const user = await loginUser(input);
  const credentials = await listProviderCredentials(user.id);
  return { user, credentials };
}

export async function logoutAction(): Promise<void> {
  await logoutUser();
}

export async function saveProviderKeyAction(input: {
  provider: ProviderId;
  apiKey?: string;
  baseUrl?: string;
}): Promise<ProviderCredentialRecord[]> {
  const user = await requireUser();
  await saveProviderCredential({
    userId: user.id,
    provider: input.provider,
    apiKey: input.apiKey,
    baseUrl: input.baseUrl,
  });
  return listProviderCredentials(user.id);
}

export async function deleteProviderKeyAction(
  provider: ProviderId,
): Promise<ProviderCredentialRecord[]> {
  const user = await requireUser();
  await deleteProviderCredential(user.id, provider);
  return listProviderCredentials(user.id);
}

function mapDoc(doc: GenerationDoc): GenerationRecord {
  return {
    id: doc._id,
    provider: doc.provider,
    modelId: doc.modelId,
    modelLabel: doc.modelLabel,
    surface: doc.surface,
    prompt: doc.prompt,
    settings: doc.settings ?? {},
    mediaInputs: doc.mediaInputs ?? {},
    status: doc.status,
    outputs: doc.outputs ?? [],
    errorMessage: doc.errorMessage,
    isFavorite: Boolean(doc.isFavorite),
    createdAt: doc.createdAt.toISOString(),
    completedAt: doc.completedAt ? doc.completedAt.toISOString() : null,
  };
}

export async function listGenerationsAction(): Promise<GenerationRecord[]> {
  const user = await getCurrentUser();
  if (!user) return [];
  const { generations } = await getCollections();
  const docs = await generations
    .find({ userId: user.id, deletedAt: null })
    .sort({ createdAt: -1 })
    .limit(120)
    .toArray();
  return docs.map(mapDoc);
}

export async function submitGenerationAction(plane: GenerationPlane): Promise<GenerationRecord> {
  const user = await requireUser();
  const model = getModelById(plane.model);
  const prompt = plane.prompt.trim();
  if (!prompt) throw new Error("Enter a prompt");

  const resolvedSettings = resolveModelSettings(model, plane.settings);
  const cleanPlane: GenerationPlane = {
    model: model.id,
    prompt,
    media: plane.media,
    settings: resolvedSettings,
  };

  const doc: GenerationDoc = {
    _id: crypto.randomUUID(),
    userId: user.id,
    provider: model.provider,
    modelId: model.id,
    modelLabel: model.label,
    surface: model.surface,
    prompt,
    settings: resolvedSettings,
    mediaInputs: plane.media,
    externalRequestId: null,
    externalMeta: null,
    status: "queued",
    outputs: [],
    errorMessage: null,
    isFavorite: false,
    deletedAt: null,
    createdAt: new Date(),
    completedAt: null,
  };

  const { generations } = await getCollections();
  await generations.insertOne(doc);

  try {
    const creds = await resolveProviderCredential(user.id, model.provider);
    const result = await submitWithProvider({
      model,
      plane: cleanPlane,
      apiKey: creds.apiKey,
      baseUrl: creds.baseUrl || "",
    });

    if (result.kind === "completed") {
      const savedOutputs: GenerationOutputItem[] = [];
      for (let i = 0; i < result.outputs.length; i++) {
        const out = result.outputs[i];
        const asset = await saveRemoteUrlToLocal({
          userId: user.id,
          remoteUrl: out.remoteUrl,
          fallbackName: `${model.id}-${i + 1}.${out.kind === "video" ? "mp4" : "png"}`,
          headers: out.headers,
        });
        savedOutputs.push({ url: asset.url, kind: out.kind });
      }

      const completedAt = new Date();
      await generations.updateOne(
        { _id: doc._id },
        { $set: { status: "completed", outputs: savedOutputs, completedAt } },
      );
      return mapDoc({ ...doc, status: "completed", outputs: savedOutputs, completedAt });
    }

    const externalMeta = result.meta ?? {};
    await generations.updateOne(
      { _id: doc._id },
      {
        $set: {
          status: "running",
          externalRequestId: result.externalRequestId,
          externalMeta,
        },
      },
    );
    return mapDoc({
      ...doc,
      status: "running",
      externalRequestId: result.externalRequestId,
      externalMeta,
    });
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    const completedAt = new Date();
    await generations.updateOne(
      { _id: doc._id },
      { $set: { status: "failed", errorMessage, completedAt } },
    );
    return mapDoc({ ...doc, status: "failed", errorMessage, completedAt });
  }
}

export async function pollGenerationsAction(ids: string[]): Promise<GenerationRecord[]> {
  const user = await requireUser();
  if (!ids.length) return [];

  const { generations } = await getCollections();
  const results: GenerationRecord[] = [];

  for (const id of ids.slice(0, 12)) {
    const doc = await generations.findOne({ _id: id, userId: user.id });
    if (!doc) continue;

    if (doc.status === "completed" || doc.status === "failed" || !doc.externalRequestId) {
      results.push(mapDoc(doc));
      continue;
    }

    try {
      const model = getModelById(doc.modelId);
      const creds = await resolveProviderCredential(user.id, model.provider);
      const poll = await pollWithProvider({
        model,
        externalRequestId: doc.externalRequestId,
        meta: doc.externalMeta ?? {},
        apiKey: creds.apiKey,
        baseUrl: creds.baseUrl || "",
      });

      if (poll.status === "completed") {
        const savedOutputs: GenerationOutputItem[] = [];
        for (let i = 0; i < poll.outputs.length; i++) {
          const out = poll.outputs[i];
          const asset = await saveRemoteUrlToLocal({
            userId: user.id,
            remoteUrl: out.remoteUrl,
            fallbackName: `${model.id}-${i + 1}.${out.kind === "video" ? "mp4" : "png"}`,
            headers: out.headers,
          });
          savedOutputs.push({ url: asset.url, kind: out.kind });
        }
        const completedAt = new Date();
        await generations.updateOne(
          { _id: doc._id },
          { $set: { status: "completed", outputs: savedOutputs, completedAt } },
        );
        results.push(mapDoc({ ...doc, status: "completed", outputs: savedOutputs, completedAt }));
      } else if (poll.status === "failed") {
        const completedAt = new Date();
        await generations.updateOne(
          { _id: doc._id },
          { $set: { status: "failed", errorMessage: poll.error, completedAt } },
        );
        results.push(
          mapDoc({ ...doc, status: "failed", errorMessage: poll.error, completedAt }),
        );
      } else {
        results.push(mapDoc(doc));
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      const completedAt = new Date();
      await generations.updateOne(
        { _id: doc._id },
        { $set: { status: "failed", errorMessage, completedAt } },
      );
      results.push(mapDoc({ ...doc, status: "failed", errorMessage, completedAt }));
    }
  }

  return results;
}

export async function setFavoriteAction(ids: string[], isFavorite: boolean): Promise<void> {
  const user = await requireUser();
  if (!ids.length) return;
  const { generations } = await getCollections();
  await generations.updateMany(
    { _id: { $in: ids }, userId: user.id },
    { $set: { isFavorite } },
  );
}

export async function softDeleteGenerationsAction(ids: string[]): Promise<void> {
  const user = await requireUser();
  if (!ids.length) return;
  const { generations } = await getCollections();
  await generations.updateMany(
    { _id: { $in: ids }, userId: user.id },
    { $set: { deletedAt: new Date() } },
  );
}

export async function restoreGenerationsAction(ids: string[]): Promise<void> {
  const user = await requireUser();
  if (!ids.length) return;
  const { generations } = await getCollections();
  await generations.updateMany(
    { _id: { $in: ids }, userId: user.id },
    { $set: { deletedAt: null } },
  );
}
