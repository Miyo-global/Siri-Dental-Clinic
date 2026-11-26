import { getStaff } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { audit } from "@/lib/audit";
import { auditRows } from "@/lib/admin/audit-query";

const cell = (v: unknown) => {
  let s = v == null ? "" : typeof v === "string" ? v : v instanceof Date ? v.toISOString() : JSON.stringify(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
};

export async function GET(req: Request) {
  const s = await getStaff();
  if (!s) return new Response("Please sign in.", { status: 401 });
  if (!can(s.role, "audit.view")) return new Response("Permission denied.", { status: 403 });
  const f = Object.fromEntries(new URL(req.url).searchParams);
  const rows = await auditRows(f, 20000);
  const head = ["id", "created_at_utc", "user_email", "user_id", "action", "entity", "entity_id", "ip", "detail"];
  const body = rows.map((r) => [r.id, r.createdAt, r.userEmail, r.userId, r.action, r.entity, r.entityId, r.ip, r.detail].map(cell).join(","));
  await audit(s, "audit.export", "audit_log", undefined, { filter: f, rows: rows.length });
  return new Response([head.join(","), ...body].join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="audit-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
