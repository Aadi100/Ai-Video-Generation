import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/server/auth";
import { mimeFromExt, resolveSafeStoragePath } from "@/server/storage";

export async function GET(
  request: Request,
  context: { params: Promise<{ path: string[] }> },
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { path: segments } = await context.params;
  if (!segments?.length) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const decoded = segments.map((s) => decodeURIComponent(s));
  // Format: <uploads|outputs>/<userId>/<filename>
  const ownerFolder = decoded[1];
  const safeUser = user.id.replace(/[^a-zA-Z0-9-]/g, "");
  if (!ownerFolder || ownerFolder.toLowerCase() !== safeUser.toLowerCase()) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let fullPath: string;
  try {
    fullPath = resolveSafeStoragePath(decoded.join("/"));
  } catch {
    return NextResponse.json({ error: "Invalid path" }, { status: 400 });
  }

  let stat: fs.Stats;
  try {
    stat = await fsp.stat(fullPath);
  } catch {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const contentType = mimeFromExt(path.extname(fullPath));
  const totalSize = stat.size;
  const rangeHeader = request.headers.get("range");

  if (rangeHeader) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader);
    if (!match) {
      return new NextResponse(null, { status: 416 });
    }
    const start = match[1] ? Number(match[1]) : 0;
    const end = match[2] ? Math.min(Number(match[2]), totalSize - 1) : totalSize - 1;
    if (start > end || start >= totalSize) {
      return new NextResponse(null, { status: 416 });
    }
    const chunkSize = end - start + 1;
    const stream = fs.createReadStream(fullPath, { start, end });
    return new NextResponse(stream as unknown as ReadableStream, {
      status: 206,
      headers: {
        "Content-Type": contentType,
        "Content-Range": `bytes ${start}-${end}/${totalSize}`,
        "Accept-Ranges": "bytes",
        "Content-Length": String(chunkSize),
        "Cache-Control": "private, max-age=31536000, immutable",
      },
    });
  }

  const stream = fs.createReadStream(fullPath);
  return new NextResponse(stream as unknown as ReadableStream, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Accept-Ranges": "bytes",
      "Content-Length": String(totalSize),
      "Cache-Control": "private, max-age=31536000, immutable",
    },
  });
}
