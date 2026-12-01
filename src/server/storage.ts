import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { getCollections, type MediaAssetDoc } from "./db";

export type MediaKind = "image" | "video" | "audio";
export type MediaSource = "upload" | "generated";

export type StoredAsset = {
  id: string;
  kind: MediaKind;
  source: MediaSource;
  fileName: string;
  mimeType: string;
  relativePath: string;
  url: string;
  byteSize: number;
  createdAt: string;
};

export function getStorageRoot(): string {
  const configured = process.env.LOCAL_STORAGE_DIR || "./storage";
  return path.resolve(/*turbopackIgnore: true*/ process.cwd(), configured);
}

export function resolveSafeStoragePath(relativePath: string): string {
  const root = getStorageRoot();
  const normalized = relativePath.replace(/\\/g, "/").replace(/^\/+/, "");
  const resolved = path.resolve(/*turbopackIgnore: true*/ root, normalized);
  if (!resolved.startsWith(root + path.sep) && resolved !== root) {
    throw new Error("Invalid storage path");
  }
  return resolved;
}

export function mediaUrlFromRelativePath(relativePath: string): string {
  const clean = relativePath
    .replace(/\\/g, "/")
    .split("/")
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment))
    .join("/");
  return `/api/media/${clean}`;
}

export function inferMediaKind(mimeType: string): MediaKind {
  if (mimeType.startsWith("video/")) return "video";
  if (mimeType.startsWith("audio/")) return "audio";
  return "image";
}

function extensionForMime(mimeType: string, fallbackName: string): string {
  const fromName = path.extname(fallbackName).toLowerCase();
  if (fromName && /^\.[a-z0-9]{1,8}$/.test(fromName)) return fromName;
  const map: Record<string, string> = {
    "image/png": ".png",
    "image/jpeg": ".jpg",
    "image/webp": ".webp",
    "image/gif": ".gif",
    "video/mp4": ".mp4",
    "video/webm": ".webm",
    "audio/mpeg": ".mp3",
    "audio/wav": ".wav",
    "audio/ogg": ".ogg",
  };
  return map[mimeType] ?? ".bin";
}

function toStoredAsset(doc: MediaAssetDoc): StoredAsset {
  return {
    id: doc._id,
    kind: doc.kind,
    source: doc.source,
    fileName: doc.fileName,
    mimeType: doc.mimeType,
    relativePath: doc.relativePath,
    url: mediaUrlFromRelativePath(doc.relativePath),
    byteSize: doc.byteSize,
    createdAt: doc.createdAt.toISOString(),
  };
}

export async function saveBufferAsset(input: {
  userId: string;
  buffer: Buffer;
  fileName: string;
  mimeType: string;
  source: MediaSource;
}): Promise<StoredAsset> {
  const safeUser = input.userId.replace(/[^a-zA-Z0-9-]/g, "");
  const ext = extensionForMime(input.mimeType, input.fileName);
  const folder = input.source === "generated" ? "outputs" : "uploads";
  const diskName = `${Date.now()}-${crypto.randomUUID()}${ext}`;
  const relativePath = `${folder}/${safeUser}/${diskName}`;
  const fullPath = resolveSafeStoragePath(relativePath);

  await fs.mkdir(path.dirname(fullPath), { recursive: true });
  await fs.writeFile(fullPath, input.buffer);

  const doc: MediaAssetDoc = {
    _id: crypto.randomUUID(),
    userId: input.userId,
    kind: inferMediaKind(input.mimeType),
    source: input.source,
    fileName: input.fileName.slice(0, 250),
    mimeType: input.mimeType.slice(0, 115),
    relativePath,
    byteSize: input.buffer.byteLength,
    createdAt: new Date(),
  };

  const { mediaAssets } = await getCollections();
  await mediaAssets.insertOne(doc);

  return toStoredAsset(doc);
}

export async function saveRemoteUrlToLocal(input: {
  userId: string;
  remoteUrl: string;
  fallbackName: string;
  headers?: Record<string, string>;
}): Promise<StoredAsset> {
  if (input.remoteUrl.startsWith("/api/media/")) {
    const rel = decodeURIComponent(input.remoteUrl.replace(/^\/api\/media\//, ""));
    const fullPath = resolveSafeStoragePath(rel);
    const stat = await fs.stat(fullPath);
    return {
      id: crypto.randomUUID(),
      kind: rel.endsWith(".mp4") || rel.endsWith(".webm") ? "video" : "image",
      source: "generated",
      fileName: path.basename(rel),
      mimeType: mimeFromExt(path.extname(rel)),
      relativePath: rel,
      url: input.remoteUrl,
      byteSize: stat.size,
      createdAt: new Date().toISOString(),
    };
  }

  if (input.remoteUrl.startsWith("data:")) {
    const match = /^data:([^;]+);base64,(.+)$/.exec(input.remoteUrl);
    if (!match) throw new Error("Invalid data URI returned by provider");
    const mimeType = match[1];
    const buffer = Buffer.from(match[2], "base64");
    return saveBufferAsset({
      userId: input.userId,
      buffer,
      fileName: input.fallbackName,
      mimeType,
      source: "generated",
    });
  }

  const response = await fetch(input.remoteUrl, { headers: input.headers });
  if (!response.ok) {
    throw new Error(`Failed to fetch generated media (${response.status})`);
  }
  const arrayBuf = await response.arrayBuffer();
  const contentType = response.headers.get("content-type")?.split(";")[0]?.trim() || "image/png";
  return saveBufferAsset({
    userId: input.userId,
    buffer: Buffer.from(arrayBuf),
    fileName: input.fallbackName,
    mimeType: contentType,
    source: "generated",
  });
}

export async function readAssetBytesForProvider(relativeOrLocalUrl: string): Promise<{
  buffer: Buffer;
  mimeType: string;
  fileName: string;
}> {
  if (relativeOrLocalUrl.startsWith("/api/media/")) {
    const rel = decodeURIComponent(relativeOrLocalUrl.replace(/^\/api\/media\//, ""));
    const fullPath = resolveSafeStoragePath(rel);
    const buffer = await fs.readFile(fullPath);
    return {
      buffer,
      mimeType: mimeFromExt(path.extname(fullPath)),
      fileName: path.basename(fullPath),
    };
  }
  const response = await fetch(relativeOrLocalUrl);
  if (!response.ok) {
    throw new Error(`Could not read input asset (${response.status})`);
  }
  const buffer = Buffer.from(await response.arrayBuffer());
  const mimeType = response.headers.get("content-type")?.split(";")[0]?.trim() || "image/png";
  return { buffer, mimeType, fileName: "input.png" };
}

export async function listUserAssets(userId: string, kind?: MediaKind): Promise<StoredAsset[]> {
  const { mediaAssets } = await getCollections();
  const query = kind ? { userId, kind } : { userId };
  const rows = await mediaAssets.find(query).sort({ createdAt: -1 }).limit(120).toArray();
  return rows.map(toStoredAsset);
}

export async function deleteUserAsset(userId: string, assetId: string): Promise<void> {
  const { mediaAssets } = await getCollections();
  const existing = await mediaAssets.findOne({ _id: assetId, userId });
  if (!existing) return;

  await mediaAssets.deleteOne({ _id: assetId, userId });

  try {
    await fs.unlink(resolveSafeStoragePath(existing.relativePath));
  } catch {
    // Ignore missing file on disk
  }
}

export function mimeFromExt(ext: string): string {
  switch (ext.toLowerCase()) {
    case ".png":
      return "image/png";
    case ".jpg":
    case ".jpeg":
      return "image/jpeg";
    case ".webp":
      return "image/webp";
    case ".gif":
      return "image/gif";
    case ".mp4":
      return "video/mp4";
    case ".webm":
      return "video/webm";
    case ".mp3":
      return "audio/mpeg";
    case ".wav":
      return "audio/wav";
    case ".ogg":
      return "audio/ogg";
    default:
      return "application/octet-stream";
  }
}
