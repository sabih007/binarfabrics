/* ==========================================================================
   GET /api/uploads/[id] — serve an uploaded photo

   Public on purpose: these are shop images, shown on product cards, the
   catalogue and order emails. The id is a cuid, so nothing is enumerable.

   Rows are immutable — an edit uploads a new row — so the response can be
   cached forever by the browser and the CDN.
   ========================================================================== */

import { prisma } from "@/lib/db";

export const runtime = "nodejs";

const CACHE = "public, max-age=31536000, s-maxage=31536000, immutable";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;

  const upload = await prisma.upload.findUnique({
    where: { id },
    select: { data: true, mime: true, bytes: true },
  });

  if (!upload) {
    return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  }

  return new Response(new Uint8Array(upload.data), {
    headers: {
      "Content-Type": upload.mime,
      "Content-Length": String(upload.bytes),
      "Cache-Control": CACHE,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
