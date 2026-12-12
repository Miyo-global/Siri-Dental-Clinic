import { pgId } from "@/lib/admin/guard";
import { getStaff } from "@/lib/auth";
import { canSeePatient } from "@/lib/crm/scope";

import { can } from "@/lib/permissions";
import { audit } from "@/lib/audit";
import { loadInvoiceView, renderDocx, renderImage, renderPdf } from "@/lib/crm/invoice-render";

const TYPES = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
} as const;

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await getStaff();
  if (!s) return new Response("Please sign in.", { status: 401 });
  if (!can(s.role, "invoices.view")) return new Response("Permission denied.", { status: 403 });
  const id = pgId((await params).id);
  const format = new URL(req.url).searchParams.get("format") ?? "pdf";
  if (!Number.isInteger(id) || id <= 0 || !(format in TYPES)) return new Response("Not found.", { status: 404 });
  const v = await loadInvoiceView(id);
  if (!v || !(await canSeePatient(s, v.patient.id))) return new Response("Not found.", { status: 404 });
  const f = format as keyof typeof TYPES;
  const body = f === "pdf" ? await renderPdf(id) : f === "docx" ? await renderDocx(id) : await renderImage(id, f);
  await audit(s, "invoice.download", "invoice", id, { format: f });
  return new Response(new Uint8Array(body), { headers: {
    "Content-Type": TYPES[f],
    "Content-Disposition": `attachment; filename="${v.fileBase}.${f}"`,
    "Cache-Control": "private, no-store",
  } });
}
