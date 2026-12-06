import { randomUUID } from "node:crypto";
import { z } from "zod";
import { getStaff } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { audit } from "@/lib/audit";
import { db, schema } from "@/lib/db";
import { putPrivate, r2Configured } from "@/lib/r2";
import { canSeePatient } from "@/lib/crm/scope";
import { parseTeeth } from "@/lib/crm/patient-utils";
import { FILE_EXT, FILE_KIND_IDS, MAX_PATIENT_FILE_BYTES, sniffMime } from "@/lib/crm/patient-files";

export const maxDuration = 60;

const Meta = z.object({
  patientId: z.coerce.number().int().positive(),
  kind: z.enum(FILE_KIND_IDS),
  width: z.union([z.literal(""), z.coerce.number().int().positive().max(100000)]).optional().transform((v) => v || null),
  height: z.union([z.literal(""), z.coerce.number().int().positive().max(100000)]).optional().transform((v) => v || null),
  takenOn: z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]).optional()
    .refine((v) => !v || v <= new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10), "The date cannot be in the future."),
  teeth: z.string().max(200).optional(),
  note: z.string().trim().max(500).optional(),
});

/**
 * Adds an X-ray, photo or scan for one patient. The file comes through this route (the bucket has no browser CORS),
 * its type is checked from its bytes, and it is stored under a random private key.
 * ponytail: Vercel caps a request at 4.5 MB, hence the 4 MB file limit; switch to signed direct uploads once the bucket allows CORS.
 */
export async function POST(req: Request) {
  const s = await getStaff();
  if (!s) return Response.json({ error: "Please sign in again." }, { status: 401 });
  if (!can(s.role, "patients.clinical")) return Response.json({ error: "Only clinicians can add X-rays and photos." }, { status: 403 });
  if (!r2Configured()) return Response.json({ error: "File storage is not set up yet." }, { status: 503 });
  const fd = await req.formData().catch(() => null);
  const file = fd?.get("file");
  if (!fd || !(file instanceof File)) return Response.json({ error: "Choose a file first." }, { status: 400 });
  if (file.size > MAX_PATIENT_FILE_BYTES) return Response.json({ error: "The file is too large. The limit is 4 MB." }, { status: 413 });
  const meta = Meta.safeParse(Object.fromEntries([...fd.entries()].filter(([k]) => k !== "file")));
  if (!meta.success) return Response.json({ error: meta.error.issues[0]?.message || "Please check the details." }, { status: 400 });
  const d = meta.data;
  if (!(await canSeePatient(s, d.patientId))) return Response.json({ error: "You do not have access to this patient." }, { status: 403 });
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = sniffMime(bytes);
  if (!mime) return Response.json({ error: "Use a JPG, PNG, WebP or PDF. This file is not one of those." }, { status: 415 });
  const key = `patient-files/${d.patientId}/${randomUUID()}.${FILE_EXT[mime]}`;
  try {
    await putPrivate(key, bytes, mime);
  } catch (e) {
    console.error("[patient-files] put", e);
    return Response.json({ error: "The file could not be stored. Please try again." }, { status: 502 });
  }
  const [row] = await db().insert(schema.patientFiles).values({
    patientId: d.patientId, kind: d.kind, r2Key: key, mime, size: bytes.byteLength, width: d.width, height: d.height,
    takenOn: d.takenOn || null, teeth: parseTeeth(d.teeth).join(", ") || null, note: d.note || null, uploadedBy: s.userId,
  }).returning({ id: schema.patientFiles.id });
  await audit(s, "patient.file_add", "patient", d.patientId, { fileId: row.id, kind: d.kind, size: bytes.byteLength });
  return Response.json({ ok: true, id: row.id });
}
