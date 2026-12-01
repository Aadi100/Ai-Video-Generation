import { MongoClient, type Collection, type Db } from "mongodb";
import type { MediaAttachment, MediaRole, Surface } from "@/generation/catalog/types";

export type ProviderId =
  | "fal"
  | "replicate"
  | "google"
  | "runware"
  | "openai"
  | "comfyui"
  | "local_api";

export type UserDoc = {
  _id: string;
  email: string;
  displayName: string;
  passwordHash: string;
  createdAt: Date;
};

export type SessionDoc = {
  _id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  createdAt: Date;
};

export type ProviderKeyDoc = {
  _id: string;
  userId: string;
  provider: ProviderId;
  encryptedValue: string;
  baseUrl: string | null;
  updatedAt: Date;
};

export type MediaAssetDoc = {
  _id: string;
  userId: string;
  kind: "image" | "video" | "audio";
  source: "upload" | "generated";
  fileName: string;
  mimeType: string;
  relativePath: string;
  byteSize: number;
  width?: number;
  height?: number;
  createdAt: Date;
};

export type GenerationDoc = {
  _id: string;
  userId: string;
  provider: ProviderId;
  modelId: string;
  modelLabel: string;
  surface: Surface;
  prompt: string;
  settings: Record<string, string | number | boolean>;
  mediaInputs: Partial<Record<MediaRole, MediaAttachment[]>>;
  externalRequestId: string | null;
  externalMeta: Record<string, unknown> | null;
  status: "queued" | "running" | "completed" | "failed";
  outputs: Array<{ url: string; kind: "image" | "video" }>;
  errorMessage: string | null;
  isFavorite: boolean;
  deletedAt: Date | null;
  createdAt: Date;
  completedAt: Date | null;
};

const MONGODB_URI = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017";
const MONGODB_DB = process.env.MONGODB_DB || "AetherStudioDB";

declare global {
  var __aetherMongoClientPromise: Promise<MongoClient> | undefined;
  var __aetherMongoIndexesReady: Promise<void> | undefined;
}

async function getClient(): Promise<MongoClient> {
  if (!globalThis.__aetherMongoClientPromise) {
    const client = new MongoClient(MONGODB_URI);
    globalThis.__aetherMongoClientPromise = client.connect();
  }
  return globalThis.__aetherMongoClientPromise;
}

async function ensureIndexes(db: Db): Promise<void> {
  await Promise.all([
    db.collection<UserDoc>("users").createIndex({ email: 1 }, { unique: true }),
    db.collection<SessionDoc>("sessions").createIndex({ tokenHash: 1 }, { unique: true }),
    db.collection<SessionDoc>("sessions").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    db
      .collection<ProviderKeyDoc>("providerKeys")
      .createIndex({ userId: 1, provider: 1 }, { unique: true }),
    db.collection<MediaAssetDoc>("mediaAssets").createIndex({ userId: 1, createdAt: -1 }),
    db.collection<GenerationDoc>("generations").createIndex({ userId: 1, createdAt: -1 }),
  ]);
}

export async function getDb(): Promise<Db> {
  const client = await getClient();
  const db = client.db(MONGODB_DB);
  if (!globalThis.__aetherMongoIndexesReady) {
    globalThis.__aetherMongoIndexesReady = ensureIndexes(db).catch((err) => {
      globalThis.__aetherMongoIndexesReady = undefined;
      throw err;
    });
  }
  await globalThis.__aetherMongoIndexesReady;
  return db;
}

export async function getCollections(): Promise<{
  users: Collection<UserDoc>;
  sessions: Collection<SessionDoc>;
  providerKeys: Collection<ProviderKeyDoc>;
  mediaAssets: Collection<MediaAssetDoc>;
  generations: Collection<GenerationDoc>;
}> {
  const db = await getDb();
  return {
    users: db.collection<UserDoc>("users"),
    sessions: db.collection<SessionDoc>("sessions"),
    providerKeys: db.collection<ProviderKeyDoc>("providerKeys"),
    mediaAssets: db.collection<MediaAssetDoc>("mediaAssets"),
    generations: db.collection<GenerationDoc>("generations"),
  };
}
