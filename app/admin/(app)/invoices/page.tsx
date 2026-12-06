import Link from "next/link";
import { and, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { can } from "@/lib/permissions";
import { requireStaff } from "@/lib/admin/guard";
import { istDayKey, istMonthRange } from "@/lib/admin/ist";
import { rupees } from "@/lib/crm/format";
import { balance, INVOICE_STATUS } from "@/lib/crm/invoice";
import { patientScope } from "@/lib/crm/scope";
import { Denied, Empty, PageHead } from "../../_components/ui";
import { InvoiceStatusPill } from "./StatusPill";
import { invoiceRows, invoiceWhere, type InvoiceFilter } from "./query";

export const metadata = { title: "Invoices", robots: { index: false, follow: false } };

const PER = 25;
const { invoices, payments, patients } = schema;

export default async function InvoicesPage({ searchParams }: { searchParams: Promise<InvoiceFilter> }) {
  const s = await requireStaff();
  if (!can(s.role, "invoices.view")) return <Denied what="invoices" />;
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const today = istDayKey(new Date());
  const month = today.slice(0, 7);
  const { from: mFrom, to: mTo } = istMonthRange(month);
  const scope = patientScope(s);
  const where = and(invoiceWhere(sp), scope);
  // Totals for a scoped person (doctor, assistant) count only their own patients.
  const mine = scope ? sql`${invoices.patientId} in (select ${patients.id} from ${patients} where ${scope})` : undefined;

  const [rows, [{ n }], [issued], [collected], [outstanding]] = await Promise.all([
    invoiceRows(sp, PER, (page - 1) * PER, scope),
    db().select({ n: sql<number>`count(*)::int` }).from(invoices).innerJoin(patients, eq(patients.id, invoices.patientId)).where(where),
    db().select({ n: sql<number>`count(*)::int`, sum: sql<number>`coalesce(sum(${invoices.totalPaise}), 0)::bigint` }).from(invoices)
      .where(and(mine, inArray(invoices.status, ["issued", "partially_paid", "paid"]), gte(invoices.issueDate, `${month}-01`), lt(invoices.issueDate, `${month}-32`))),
    db().select({ sum: sql<number>`coalesce(sum(${payments.amountPaise}), 0)::bigint` }).from(payments)
      .innerJoin(invoices, eq(invoices.id, payments.invoiceId)).where(and(mine, gte(payments.paidAt, mFrom), lt(payments.paidAt, mTo), sql`${invoices.status} <> 'void'`)),
    db().select({ n: sql<number>`count(*)::int`, sum: sql<number>`coalesce(sum(${invoices.totalPaise} - ${invoices.paidPaise}), 0)::bigint` }).from(invoices)
      .where(and(mine, inArray(invoices.status, ["issued", "partially_paid"]))),
  ]);
  const pages = Math.max(1, Math.ceil(n / PER));
  const qs = new URLSearchParams(Object.entries(sp).filter(([k, v]) => v && k !== "page") as [string, string][]).toString();
  const pageHref = (p: number) => `/admin/invoices?${qs ? `${qs}&` : ""}page=${p}`;
  const exportHref = (f: string) => `/admin/invoices/export?${qs ? `${qs}&` : ""}format=${f}`;

  return (
    <>
      <PageHead
        eyebrow="Billing"
        title="Invoices"
        sub={`${n} invoice${n === 1 ? "" : "s"}`}
        actions={<>
          <a className="btn ghost" href={exportHref("csv")} download>Export CSV</a>
          <a className="btn ghost" href={exportHref("xlsx")} download>Export XLSX</a>
          {can(s.role, "invoices.edit") && <Link href="/admin/invoices/new" className="btn primary">New invoice</Link>}
        </>}
      />
      <section className="kpis" aria-label="This month">
        <div className="card kpi"><span className="eyebrow">Issued this month</span><strong>{rupees(Number(issued.sum))}</strong><span className="meta">{issued.n} invoice{issued.n === 1 ? "" : "s"}</span></div>
        <div className="card kpi"><span className="eyebrow">Collected this month</span><strong>{rupees(Number(collected.sum))}</strong><span className="meta">Payments received</span></div>
        <Link className="card kpi" href="/admin/invoices?status=issued"><span className="eyebrow">Outstanding</span><strong>{rupees(Number(outstanding.sum))}</strong><span className="meta">{outstanding.n} unpaid or part paid</span></Link>
      </section>
      <form className="filters card" role="search" aria-label="Filter invoices">
        <label className="field"><span>Search number, patient, code or phone</span><input name="q" type="search" defaultValue={sp.q} /></label>
        <label className="field"><span>Status</span>
          <select name="status" defaultValue={sp.status || ""}><option value="">Any</option>{Object.entries(INVOICE_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>
        </label>
        <label className="field"><span>Issued from</span><input name="from" type="date" defaultValue={sp.from} /></label>
        <label className="field"><span>Issued to</span><input name="to" type="date" defaultValue={sp.to} /></label>
        <button className="btn">Apply</button>
        {qs && <Link className="btn ghost" href="/admin/invoices">Clear</Link>}
      </form>
      {rows.length === 0 ? (
        <div className="card"><Empty title={qs ? "No invoices match these filters" : "No invoices yet"}>{qs ? <Link href="/admin/invoices">Clear filters</Link> : can(s.role, "invoices.edit") && <Link href="/admin/invoices/new">Create the first invoice</Link>}</Empty></div>
      ) : (
        <div className="table-wrap card flush">
          <table className="table">
            <thead><tr><th scope="col">Number</th><th scope="col">Date</th><th scope="col">Patient</th><th scope="col" className="num">Total</th><th scope="col" className="num">Paid</th><th scope="col" className="num">Balance</th><th scope="col">Status</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="nowrap"><Link href={`/admin/invoices/${r.id}`} className="strong">{r.status === "draft" ? `Draft #${r.id}` : r.number}</Link></td>
                  <td className="meta">{r.issueDate}</td>
                  <td><Link href={`/admin/patients/${r.patientId}`}>{r.patientName}</Link><div className="meta">{r.patientCode}</div></td>
                  <td className="num">{rupees(r.totalPaise)}</td>
                  <td className="num">{rupees(r.paidPaise)}</td>
                  <td className="num">{r.status === "void" || r.status === "draft" ? "" : rupees(balance(r.totalPaise, r.paidPaise))}</td>
                  <td><InvoiceStatusPill status={r.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {pages > 1 && (
        <nav className="pager" aria-label="Pages">
          {page > 1 ? <Link className="btn sm" href={pageHref(page - 1)}>Previous</Link> : <span />}
          <span className="meta">Page {page} of {pages}</span>
          {page < pages ? <Link className="btn sm" href={pageHref(page + 1)}>Next</Link> : <span />}
        </nav>
      )}
    </>
  );
}
