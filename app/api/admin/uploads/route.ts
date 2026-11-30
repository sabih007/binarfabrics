/* ==========================================================================
   POST /api/admin/uploads — store a photo and hand back its URL
   GET  /api/admin/uploads — recent uploads, newest first (for the picker)
   ========================================================================== */

import { clientIp, handler, ok, HttpError } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { enforce } from "@/lib/rate-limit";
import {
  ALLOWED_MIME,
  MAX_UPLOAD_BYTES,
  prettyBytes,
  safeFilename,
  sniffMime,
  uploadUrl,
} from "@/lib/uploads";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const GET = handler(async (req: Request) => {
  await requireAdmin();

  const limit = Math.min(60, Math.max(1, Number(new URL(req.url).searchParams.get("limit") ?? 24)));

  const rows = await prisma.upload.findMany({
    orderBy: { createdAt: "desc" },
    take: limit,
    // Never select `data` here — one listing would pull every photo's bytes.
    select: { id: true, name: true, mime: true, bytes: true, createdAt: true },
  });

  return ok({
    uploads: rows.map((u) => ({
      id: u.id,
      name: u.name,
      mime: u.mime,
      bytes: u.bytes,
      url: uploadUrl(u.id),
      createdAt: u.createdAt.toISOString(),
    })),
  });
});

export const POST = handler(async (req: Request) => {
  await requireAdmin();
  enforce(`upload:${clientIp(req)}`, 60, 10 * 60_000);

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw new HttpError(400, "That upload didn't arrive in one piece. Try again.", "BAD_FORM");
  }

  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) {
    throw new HttpError(422, "Choose an image to upload.", "NO_FILE");
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new HttpError(
      413,
      `That image is ${prettyBytes(file.size)}. The limit is ${prettyBytes(MAX_UPLOAD_BYTES)}.`,
      "TOO_LARGE"
    );
  }

  const data = new Uint8Array(await file.arrayBuffer());

  // Trust the bytes, not the browser's extension-derived type.
  const mime = sniffMime(data);
  if (!mime) {
    throw new HttpError(
      415,
      `That file isn't a supported image. Use ${ALLOWED_MIME.map((m) => m.slice(6).toUpperCase()).join(", ")}.`,
      "BAD_TYPE"
    );
  }

  const upload = await prisma.upload.create({
    data: {
      name: safeFilename(file.name || "photo", mime),
      mime,
      bytes: data.byteLength,
      data: Buffer.from(data),
    },
    select: { id: true, name: true, mime: true, bytes: true },
  });

  return ok(
    {
      upload: {
        id: upload.id,
        name: upload.name,
        mime: upload.mime,
        bytes: upload.bytes,
        url: uploadUrl(upload.id),
      },
    },
    { status: 201 }
  );
});
