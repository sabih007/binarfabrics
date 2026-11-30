/* ==========================================================================
   Image uploads — shared rules for the browser and the route handlers.

   Photos are stored as rows in the `Upload` table and served by
   /api/uploads/[id]; see the model comment in prisma/schema.prisma for why
   they aren't written to public/images/.
   ========================================================================== */

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

export const ALLOWED_MIME = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
  "image/gif",
] as const;

export type UploadMime = (typeof ALLOWED_MIME)[number];

/** For <input type="file" accept="…"> */
export const UPLOAD_ACCEPT = ALLOWED_MIME.join(",");

export const uploadUrl = (id: string) => `/api/uploads/${id}`;

/** True for any path this app serves itself, i.e. not an external URL. */
export const isUploadUrl = (value: string) => value.startsWith("/api/uploads/");

export function prettyBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

const startsWith = (bytes: Uint8Array, sig: number[], at = 0) =>
  sig.every((b, i) => bytes[at + i] === b);

const ascii = (bytes: Uint8Array, at: number, text: string) =>
  startsWith(bytes, [...text].map((c) => c.charCodeAt(0)), at);

/**
 * Reads the real format out of the file's magic bytes. A browser's reported
 * MIME type comes from the file extension, so a renamed .exe would sail past
 * a type check — this doesn't.
 */
export function sniffMime(bytes: Uint8Array): UploadMime | null {
  if (bytes.length < 16) return null;
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (ascii(bytes, 0, "GIF8")) return "image/gif";
  if (ascii(bytes, 0, "RIFF") && ascii(bytes, 8, "WEBP")) return "image/webp";
  // ISO-BMFF box: [size][ftyp][brand]
  if (ascii(bytes, 4, "ftyp") && (ascii(bytes, 8, "avif") || ascii(bytes, 8, "avis"))) {
    return "image/avif";
  }
  return null;
}

/** "Floral Lawn Shoot 3.JPEG" -> "floral-lawn-shoot-3.jpeg" */
export function safeFilename(name: string, mime: UploadMime): string {
  const ext = mime === "image/jpeg" ? "jpg" : mime.slice("image/".length);
  const base =
    name
      .replace(/\.[^.]+$/, "")
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^\w\s-]/g, "")
      .trim()
      .replace(/[\s_]+/g, "-")
      .replace(/-+/g, "-")
      .slice(0, 80) || "photo";
  return `${base}.${ext}`;
}
