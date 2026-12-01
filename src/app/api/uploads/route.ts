import { NextResponse } from "next/server";
import { getCurrentUser } from "@/server/auth";
import {
  deleteUserAsset,
  listUserAssets,
  saveBufferAsset,
  type MediaKind,
} from "@/server/storage";

const MAX_UPLOAD_BYTES = 100 * 1024 * 1024; // 100 MB

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { searchParams } = new URL(request.url);
  const kindParam = searchParams.get("kind");
  const kind =
    kindParam === "image" || kindParam === "video" || kindParam === "audio"
      ? (kindParam as MediaKind)
      : undefined;
  const assets = await listUserAssets(user.id, kind);
  return NextResponse.json({ assets });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const formData = await request.formData();
  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Missing file field" }, { status: 400 });
  }
  if (file.size === 0 || file.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json({ error: "File must be between 1B and 100MB" }, { status: 400 });
  }

  const mimeType = file.type || "application/octet-stream";
  if (
    !mimeType.startsWith("image/") &&
    !mimeType.startsWith("video/") &&
    !mimeType.startsWith("audio/")
  ) {
    return NextResponse.json({ error: "Only image, video, and audio files are supported" }, { status: 400 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const asset = await saveBufferAsset({
    userId: user.id,
    buffer,
    fileName: file.name || "upload",
    mimeType,
    source: "upload",
  });

  return NextResponse.json({ asset });
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Missing id" }, { status: 400 });
  }
  await deleteUserAsset(user.id, id);
  return NextResponse.json({ ok: true });
}
