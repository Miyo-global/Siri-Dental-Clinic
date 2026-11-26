import Link from "next/link";
import { sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { can } from "@/lib/permissions";
import { requireStaff } from "@/lib/admin/guard";
import { auditRows, auditWhere, type AuditFilter } from "@/lib/admin/audit-query";
import { formatIst } from "@/lib/admin/ist";
import { Denied, Empty, PageHead } from "../../_components/ui";

export const metadata = { title: "Audit log", robots: { index: false, follow: false } };
const PER = 50;

export default async function Audit({ searchParams }: { searchParams: Promise<AuditFilter> }) {
  const s = await requireStaff();
  if (!can(s.role, "audit.view")) return <Denied what="the audit log" />;
  const f = await searchParams;
  const page = Math.max(1, Number(f.page) || 1);
  const [rows, [{ n }]] = await Promise.all([
    auditRows(f, PER, (page - 1) * PER),
    db().select({ n: sql<number>`count(*)::int` }).from(schema.auditLog).where(auditWhere(f)),
  ]);
  const qs = new URLSearchParams(Object.entries(f).filter(([k, v]) => v && k !== "page") as [string, string][]).toString();
  return (
    <>
      <PageHead eyebrow="Compliance" title="Audit log" sub={`${n} entries. Every change made in the admin is recorded here.`}
        actions={<a className="btn" href={`/admin/audit/export${qs ? `?${qs}` : ""}`}>Export CSV</a>} />
      <form className="filters card" aria-label="Filter audit log">
        <label className="field"><span>User email</span><input name="user" defaultValue={f.user} /></label>
        <label className="field"><span>Action starts with</span><input name="action" defaultValue={f.action} placeholder="post." /></label>
        <label className="field"><span>From (IST)</span><input type="date" name="from" defaultValue={f.from} /></label>
        <label className="field"><span>To (IST)</span><input type="date" name="to" defaultValue={f.to} /></label>
        <button className="btn">Apply</button>
        {qs && <Link className="btn ghost" href="/admin/audit">Clear</Link>}
      </form>
      {!rows.length ? <div className="card"><Empty title="No entries match" /></div> : (
        <div className="table-wrap card flush">
          <table className="table">
            <thead><tr><th scope="col">When</th><th scope="col">Who</th><th scope="col">Action</th><th scope="col">Item</th><th scope="col">Detail</th></tr></thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.id}>
                  <td className="meta">{formatIst(a.createdAt)}</td>
                  <td>{a.userEmail || "system"}{a.ip && <div className="meta">{a.ip}</div>}</td>
                  <td><code>{a.action}</code></td>
                  <td>{a.entity}{a.entityId ? ` #${a.entityId}` : ""}</td>
                  <td>{a.detail ? <details><summary>View</summary><pre className="code">{JSON.stringify(a.detail, null, 2)}</pre></details> : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {n > PER && (
        <nav className="pager" aria-label="Pages">
          {page > 1 ? <Link className="btn sm" href={`/admin/audit?${qs}&page=${page - 1}`}>Previous</Link> : <span />}
          <span className="meta">Page {page} of {Math.ceil(n / PER)}</span>
          {page * PER < n ? <Link className="btn sm" href={`/admin/audit?${qs}&page=${page + 1}`}>Next</Link> : <span />}
        </nav>
      )}
    </>
  );
}
