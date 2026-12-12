import Link from "next/link";
import { Fragment } from "react";
import { and, desc, gte, lt } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { can } from "@/lib/permissions";
import { requireStaff } from "@/lib/admin/guard";
import { formatIstDate, istDayKey, shiftMonth } from "@/lib/admin/ist";
import { rupees } from "@/lib/crm/format";
import { EXPENSE_CATEGORIES } from "@/lib/crm/clinical";
import { addExpense, deleteExpense } from "../../_actions/ops";
import { ActionForm } from "../../_components/ActionForm";
import { Denied, Empty, PageHead } from "../../_components/ui";

export const metadata = { title: "Expenses", robots: { index: false, follow: false } };
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export default async function ExpensesPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const s = await requireStaff();
  if (!can(s.role, "crm.settings")) return <Denied what="expenses" />;
  const today = istDayKey(new Date());
  const m0 = (await searchParams).m;
  const m = m0 && /^\d{4}-(0[1-9]|1[0-2])$/.test(m0) ? m0 : today.slice(0, 7);
  const rows = await db().select().from(schema.expenses).where(and(gte(schema.expenses.spentOn, `${m}-01`), lt(schema.expenses.spentOn, `${shiftMonth(m, 1)}-01`))).orderBy(desc(schema.expenses.spentOn));
  const byCat = new Map<string, number>();
  for (const r of rows) byCat.set(r.category, (byCat.get(r.category) ?? 0) + r.amountPaise);
  const total = rows.reduce((a, r) => a + r.amountPaise, 0);
  const label = `${MONTHS[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}`;
  return (
    <>
      <PageHead eyebrow="Clinic" title="Expenses" sub={`${label}: ${rupees(total)}`} actions={<span className="row"><Link className="btn sm ghost" href={`/admin/expenses?m=${shiftMonth(m, -1)}`}>Previous month</Link><Link className="btn sm ghost" href={`/admin/expenses?m=${shiftMonth(m, 1)}`}>Next month</Link></span>} />
      {byCat.size > 0 && <section className="card" aria-label="By category"><dl className="totals">{[...byCat.entries()].sort((a, b) => b[1] - a[1]).map(([c, p]) => <Fragment key={c}><dt>{c}</dt><dd>{rupees(p)}</dd></Fragment>)}</dl></section>}
      <section className="card stack" aria-label="Expense list">
        {rows.length === 0 ? <Empty title={`No expenses in ${label}`} /> : (
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Expenses table">
            <table className="table">
              <thead><tr><th scope="col">Date</th><th scope="col">Category</th><th scope="col">Vendor</th><th scope="col">Note</th><th scope="col" className="num">Amount</th><th scope="col"><span className="sr-only">Delete</span></th></tr></thead>
              <tbody>{rows.map((r) => (
                <tr key={r.id}><td>{formatIstDate(`${r.spentOn}T00:00:00+05:30`)}</td><td>{r.category}</td><td>{r.vendor ?? ""}</td><td>{r.note ?? ""}</td><td className="num">{rupees(r.amountPaise)}</td>
                  <td><ActionForm action={deleteExpense} className="inline" success="Deleted." confirm="Delete this expense?"><input type="hidden" name="id" value={r.id} /><button className="btn sm ghost danger" aria-label={`Delete ${r.category} ${rupees(r.amountPaise)}`}>Delete</button></ActionForm></td></tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>
      <section className="card stack" aria-labelledby="ex-h">
        <h2 id="ex-h">Add an expense</h2>
        <ActionForm action={addExpense} success="Expense added." reset label="Add expense">
          <div className="form-grid">
            <label className="field"><span>Date</span><input type="date" name="spentOn" required defaultValue={today} max={today} /></label>
            <label className="field"><span>Category</span><select name="category">{EXPENSE_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></label>
            <label className="field"><span>Amount (₹)</span><input name="amount" required inputMode="decimal" /></label>
            <label className="field"><span>Vendor</span><input name="vendor" maxLength={120} /></label>
            <label className="field span-2"><span>Note</span><input name="note" maxLength={500} /></label>
          </div>
          <div><button className="btn primary">Add expense</button></div>
        </ActionForm>
      </section>
    </>
  );
}
