import { pgId } from "@/lib/admin/guard";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getStaff } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { audit } from "@/lib/audit";
import { getPrivate } from "@/lib/r2";
import { canSeePatient } from "@/lib/crm/scope";

export const dynamic = "force-dynamic";

/** Streams one patient file to a signed-in clinician. The R2 key never reaches the browser. `?open=1` is a full view and is audited. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await getStaff();
  if (!s) return new Response("Please sign in again.", { status: 401 });
  if (!can(s.role, "patients.clinical")) return new Response("Not allowed.", { status: 403 });
  const id = pgId((await params).id);
  if (!Number.isInteger(id) || id < 1) return new Response("Not found.", { status: 404 });
  const [f] = await db().select().from(schema.patientFiles).where(eq(schema.patientFiles.id, id));
  if (!f || !(await canSeePatient(s, f.patientId))) return new Response("Not found.", { status: 404 });
  const url = new URL(req.url);
  if (url.searchParams.get("open") === "1") await audit(s, "patient.file_view", "patient", f.patientId, { fileId: f.id, kind: f.kind });
  try {
    const body = await getPrivate(f.r2Key);
    return new Response(body, {
      headers: {
        "Content-Type": f.mime,
        "Content-Length": String(f.size),
        "Content-Disposition": `${url.searchParams.get("download") === "1" ? "attachment" : "inline"}; filename="${f.kind}-${f.id}.${f.r2Key.split(".").pop()}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        // A CSP sandbox would stop Chrome's PDF viewer, so it is set for images only.
        ...(f.mime.startsWith("image/") ? { "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox" } : {}),
      },
    });
  } catch (e) {
    console.error("[patient-files] get", f.id, e);
    return new Response("The file could not be loaded.", { status: 502 });
  }
}
