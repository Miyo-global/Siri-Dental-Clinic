import { randomBytes } from "node:crypto";
import { z } from "zod";
import { getStaff } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { ALLOWED_MIME, MAX_UPLOAD_BYTES, presignPut, r2Configured } from "@/lib/r2";
import { slugify } from "@/lib/slug";

const Body = z.object({
  filename: z.string().min(1).max(200),
  mime: z.enum(ALLOWED_MIME),
  size: z.number().int().positive().max(MAX_UPLOAD_BYTES),
});

const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/avif": "avif", "image/gif": "gif" };

export async function POST(req: Request) {
  const s = await getStaff();
  if (!s) return Response.json({ error: "Please sign in again." }, { status: 401 });
  if (!can(s.role, "media.upload")) return Response.json({ error: "You do not have permission to upload." }, { status: 403 });
  if (!r2Configured()) return Response.json({ error: "R2 keys not configured." }, { status: 503 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Only JPG, PNG, WebP, AVIF or GIF up to 8 MB." }, { status: 400 });
  const { filename, mime, size } = parsed.data;
  const now = new Date();
  const base = slugify(filename.replace(/\.[^.]+$/, "")) || "image";
  const key = `uploads/${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}/${randomBytes(6).toString("hex")}-${base}.${EXT[mime]}`;
  try {
    const { url, publicUrl } = await presignPut(key, mime, size);
    return Response.json({ url, publicUrl, key });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Upload could not start." }, { status: 400 });
  }
}
