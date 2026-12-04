import Link from "next/link";
import { and, eq, gte, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { can } from "@/lib/permissions";
import { requireStaff } from "@/lib/admin/guard";
import { LEAD_STAGES, responseTime, rupees, sourceLabel } from "@/lib/crm/format";
import { Denied, Empty, PageHead } from "../../../_components/ui";

export const metadata = { title: "Lead dashboard", robots: { index: false, follow: false } };

const PERIODS = [{ id: "30", label: "30 days" }, { id: "90", label: "90 days" }, { id: "365", label: "12 months" }] as const;
const daysAgo = (d: number) => new Date(Date.now() - d * 864e5);
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

export default async function LeadDashboard({ searchParams }: { searchParams: Promise<{ days?: string; branch?: string }> }) {
  const s = await requireStaff();
  if (!can(s.role, "leads.view")) return <Denied what="lead reports" />;
  const sp = await searchParams;
  const days = PERIODS.find((p) => p.id === sp.days)?.id ?? "30";
  const branch = Number(sp.branch) || null;
  const { leads, invoices, branches } = schema;
  const since = daysAgo(Number(days));
  const where = and(gte(leads.createdAt, since), branch ? eq(leads.branchId, branch) : undefined);
  const reply = sql<number | null>`percentile_cont(0.5) within group (order by extract(epoch from (${leads.firstResponseAt} - ${leads.createdAt})))`;
  // Revenue: paid amount on invoices of patients these leads became.
  const revenue = sql<number>`coalesce((select sum(${invoices.paidPaise}) from ${invoices} where ${invoices.patientId} = any(array_agg("leads"."patient_id")) and ${invoices.status} <> 'void'), 0)::bigint`;

  const [bySource, byStage, brs] = await Promise.all([
    db().select({
      source: leads.source, n: sql<number>`count(*)::int`,
      won: sql<number>`count(*) filter (where ${leads.stage} = 'won')::int`,
      reply, revenue,
    }).from(leads).where(where).groupBy(leads.source).orderBy(sql`count(*) desc`),
    db().select({ stage: leads.stage, n: sql<number>`count(*)::int` }).from(leads).where(where).groupBy(leads.stage),
    db().select({ id: branches.id, name: branches.name }).from(branches).orderBy(branches.name),
  ]);
  const total = bySource.reduce((a, r) => a + r.n, 0);
  const won = bySource.reduce((a, r) => a + r.won, 0);
  const rev = bySource.reduce((a, r) => a + Number(r.revenue), 0);
  const maxStage = Math.max(1, ...byStage.map((r) => r.n));
  const stageN = (id: string) => byStage.find((r) => r.stage === id)?.n ?? 0;
  const ms = (sec: number | null) => (sec == null ? null : sec * 1000);

  return (
    <>
      <PageHead eyebrow="Leads" title="Lead dashboard" sub="Where enquiries come from, how fast we reply and what they turn into."
        actions={<Link className="btn" href="/admin/leads">Open pipeline</Link>} />
      <form className="filters card" method="get" aria-label="Filter the dashboard">
        <label className="field"><span>Period</span><select name="days" defaultValue={days}>{PERIODS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select></label>
        <label className="field"><span>Branch</span><select name="branch" defaultValue={branch ?? ""}><option value="">All branches</option>{brs.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
        <button className="btn">Apply</button>
        {(branch || days !== "30") && <Link className="btn ghost" href="/admin/leads/dashboard">Reset</Link>}
      </form>
      <section className="kpis" aria-label="Totals">
        <div className="card kpi"><span className="eyebrow">Leads</span><strong>{total}</strong></div>
        <div className="card kpi"><span className="eyebrow">Became patients</span><strong>{won}</strong><span className="meta">{pct(won, total)}% conversion</span></div>
        <div className="card kpi"><span className="eyebrow">Collected from these leads</span><strong>{rupees(rev)}</strong></div>
      </section>
      {total === 0 ? <Empty title="No leads in this period">Try a longer period or another branch.</Empty> : (
        <div className="stack">
          <section className="card stack" aria-labelledby="src-h">
            <h2 id="src-h">By source</h2>
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th scope="col">Source</th><th scope="col" className="num">Leads</th><th scope="col" className="num">Won</th><th scope="col" className="num">Conversion</th><th scope="col" className="num">Median first reply</th><th scope="col" className="num">Revenue</th></tr></thead>
                <tbody>
                  {bySource.map((r) => {
                    const m = ms(r.reply);
                    return (
                      <tr key={r.source}>
                        <td><Link href={`/admin/leads?view=table&source=${r.source}`}>{sourceLabel(r.source)}</Link></td>
                        <td className="num">{r.n}</td><td className="num">{r.won}</td><td className="num">{pct(r.won, r.n)}%</td>
                        <td className="num">{m == null ? <span className="meta">No replies</span> : responseTime(new Date(0), new Date(m))}</td>
                        <td className="num">{rupees(Number(r.revenue))}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
          <section className="card stack" aria-labelledby="stage-h">
            <h2 id="stage-h">By stage</h2>
            <ul className="bars">
              {LEAD_STAGES.map((st) => (
                <li key={st.id}>
                  <span>{st.label}</span>
                  <span className="bar" aria-hidden><span style={{ width: `${(stageN(st.id) / maxStage) * 100}%` }} /></span>
                  <strong className="num">{stageN(st.id)}</strong>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
      <p className="meta">First reply is measured from when the lead arrived to the first message, note or stage change.</p>
    </>
  );
}
