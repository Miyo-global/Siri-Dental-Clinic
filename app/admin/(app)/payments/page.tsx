import Link from "next/link";
import { Fragment } from "react";
import { and, desc, eq, gte, lt } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { can } from "@/lib/permissions";
import { requireStaff } from "@/lib/admin/guard";
import { patientScope } from "@/lib/crm/scope";
import { formatIst, istDayKey, istLocalToUtc } from "@/lib/admin/ist";
import { addDays } from "@/lib/crm/appointments";
import { rupees } from "@/lib/crm/format";
import { Denied, Empty, PageHead } from "../../_components/ui";

export const metadata = { title: "Payments", robots: { index: false, follow: false } };
const isDay = (v?: string) => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

/** Every payment and refund across invoices, for daily cash-up and month close. */
export default async function PaymentsPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const s = await requireStaff();
  if (!can(s.role, "invoices.view")) return <Denied what="payments" />;
  const sp = await searchParams;
  const today = istDayKey(new Date());
  const from = isDay(sp.from) ? sp.from! : `${today.slice(0, 7)}-01`;
  const to = isDay(sp.to) ? sp.to! : today;
  const p = schema.payments, i = schema.invoices;
  const rows = await db().select({ p, number: i.number, invoiceId: i.id, patient: schema.patients.name, by: schema.user.name }).from(p)
    .innerJoin(i, eq(i.id, p.invoiceId)).leftJoin(schema.patients, eq(schema.patients.id, i.patientId)).leftJoin(schema.user, eq(schema.user.id, p.recordedBy))
    .where(and(patientScope(s), gte(p.paidAt, istLocalToUtc(`${from}T00:00`)), lt(p.paidAt, istLocalToUtc(`${addDays(to, 1)}T00:00`)))).orderBy(desc(p.paidAt)).limit(2000);
  const signed = (r: (typeof rows)[number]) => (r.p.kind === "refund" ? -1 : 1) * r.p.amountPaise;
  const byMethod = new Map<string, number>();
  for (const r of rows) byMethod.set(r.p.method, (byMethod.get(r.p.method) ?? 0) + signed(r));
  const net = rows.reduce((a, r) => a + signed(r), 0);
  return (
    <>
      <PageHead eyebrow="Money" title="Payments ledger" sub={`Net collected ${rupees(net)} from ${rows.length} ${rows.length === 1 ? "entry" : "entries"}.`} />
      <form className="card row-form" method="get" aria-label="Date range">
        <label className="field"><span>From</span><input type="date" name="from" defaultValue={from} /></label>
        <label className="field"><span>To</span><input type="date" name="to" defaultValue={to} /></label>
        <button className="btn">Show</button>
        <Link className="btn ghost" href={`/admin/payments?from=${today}&to=${today}`}>Today</Link>
      </form>
      {byMethod.size > 0 && <section className="card" aria-label="By method"><dl className="totals">{[...byMethod.entries()].map(([m, v]) => <Fragment key={m}><dt>{m.toUpperCase()}</dt><dd>{rupees(v)}</dd></Fragment>)}<dt>Net</dt><dd className="grand">{rupees(net)}</dd></dl></section>}
      <section className="card stack" aria-label="Ledger">
        {rows.length === 0 ? <Empty title="No payments in this range" /> : (
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Payments table">
            <table className="table">
              <thead><tr><th scope="col">When</th><th scope="col">Invoice</th><th scope="col">Patient</th><th scope="col">Method</th><th scope="col">Reference</th><th scope="col">Recorded by</th><th scope="col" className="num">Amount</th></tr></thead>
              <tbody>{rows.map((r) => (
                <tr key={r.p.id}>
                  <td>{formatIst(r.p.paidAt)}</td>
                  <td><Link href={`/admin/invoices/${r.invoiceId}`}>{r.number}</Link></td>
                  <td>{r.patient ?? ""}</td>
                  <td>{r.p.method.toUpperCase()}{r.p.kind === "refund" ? " refund" : ""}</td>
                  <td className="mono">{r.p.reference ?? ""}</td>
                  <td>{r.by ?? ""}</td>
                  <td className="num">{rupees(signed(r))}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
