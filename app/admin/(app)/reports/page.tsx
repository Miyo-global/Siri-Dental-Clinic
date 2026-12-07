import { and, gte, lt, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireStaff } from "@/lib/admin/guard";
import { can } from "@/lib/permissions";
import { LEAD_STAGES, rupees, sourceLabel } from "@/lib/crm/format";
import { Denied, Empty, PageHead } from "../../_components/ui";

export const metadata = { title: "Reports", robots: { index: false, follow: false } };

const { leads, invoices, payments } = schema;

const RANGES = { "30": 30, "90": 90, "365": 365 } as const;
const since = (days: number) => new Date(Date.now() - days * 86400000);

export default async function Reports({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const s = await requireStaff();
  if (!can(s.role, "reports.view")) return <Denied what="reports" />;
  const { days: d } = await searchParams;
  const days = RANGES[(d ?? "90") as keyof typeof RANGES] ?? 90;
  const from = since(days);
  const inRange = and(gte(leads.createdAt, from), lt(leads.createdAt, since(0)));
  const money = can(s.role, "invoices.view");
  const [bySource, byStage, byCampaign, revenue, invStatus] = await Promise.all([
    db().select({
      source: leads.source,
      n: sql<number>`count(*)::int`,
      won: sql<number>`count(*) filter (where ${leads.stage} = 'won')::int`,
    }).from(leads).where(inRange).groupBy(leads.source).orderBy(sql`count(*) desc`),
    db().select({ stage: leads.stage, n: sql<number>`count(*)::int` }).from(leads).where(inRange).groupBy(leads.stage),
    db().select({ campaign: sql<string>`${leads.utm}->>'campaign'`, n: sql<number>`count(*)::int` }).from(leads)
      .where(and(inRange, sql`${leads.utm}->>'campaign' is not null`)).groupBy(sql`${leads.utm}->>'campaign'`).orderBy(sql`count(*) desc`).limit(10),
    money ? db().select({
      month: sql<string>`to_char(${payments.paidAt} at time zone 'Asia/Kolkata', 'YYYY-MM')`,
      paise: sql<number>`sum(${payments.amountPaise})::int`,
    }).from(payments).where(gte(payments.paidAt, from)).groupBy(sql`1`).orderBy(sql`1`) : Promise.resolve([]),
    money ? db().select({ status: invoices.status, n: sql<number>`count(*)::int`, paise: sql<number>`coalesce(sum(${invoices.totalPaise}),0)::int` })
      .from(invoices).groupBy(invoices.status) : Promise.resolve([]),
  ]);
  const total = bySource.reduce((a, b) => a + b.n, 0);
  const stage = Object.fromEntries(byStage.map((b) => [b.stage, b.n]));
  const maxRev = Math.max(1, ...revenue.map((r) => r.paise));
  return (
    <>
      <PageHead eyebrow="Growth" title="Reports" sub={`Last ${days} days. ${total} leads.`}
        actions={<nav className="row" aria-label="Range">{Object.keys(RANGES).map((k) => (
          <a key={k} className={`btn sm ${String(days) === k ? "primary" : ""}`} aria-current={String(days) === k ? "page" : undefined} href={`/admin/reports?days=${k}`}>{k} days</a>
        ))}<a className="btn sm ghost" href={`/admin/reports/export?days=${days}&format=csv`} download>CSV</a><a className="btn sm ghost" href={`/admin/reports/export?days=${days}&format=xlsx`} download>Excel</a></nav>} />
      <div className="grid-2">
        <section className="card">
          <h2>Leads by source</h2>
          {bySource.length ? (
            <div className="table-wrap" tabIndex={0} role="region" aria-label="Report table"><table className="table">
              <thead><tr><th scope="col">Source</th><th scope="col" className="num">Leads</th><th scope="col" className="num">Became patients</th><th scope="col" className="num">Conversion</th></tr></thead>
              <tbody>{bySource.map((r) => (
                <tr key={r.source}><td>{sourceLabel(r.source)}</td><td className="num">{r.n}</td><td className="num">{r.won}</td><td className="num">{r.n ? Math.round((r.won / r.n) * 100) : 0}%</td></tr>
              ))}</tbody>
            </table></div>
          ) : <Empty title="No leads in this range" />}
        </section>
        <section className="card">
          <h2>Pipeline funnel</h2>
          {LEAD_STAGES.map((st) => (
            <div className="hbar" key={st.id}>
              <span>{st.label}</span>
              <span className="bar" aria-hidden><span style={{ width: `${total ? ((stage[st.id] ?? 0) / total) * 100 : 0}%` }} /></span>
              <span className="num">{stage[st.id] ?? 0}</span>
            </div>
          ))}
        </section>
      </div>
      <div className="grid-2">
        <section className="card">
          <h2>Top campaigns (UTM)</h2>
          {byCampaign.length ? (
            <ul className="list">{byCampaign.map((c) => <li key={c.campaign}><span>{c.campaign}</span><span className="num">{c.n}</span></li>)}</ul>
          ) : <Empty title="No tagged campaigns">Add utm_campaign to ad and post links to see them here.</Empty>}
        </section>
        {money && (
          <section className="card">
            <h2>Collections by month</h2>
            {revenue.length ? revenue.map((r) => (
              <div className="hbar" key={r.month}>
                <span>{r.month}</span>
                <span className="bar" aria-hidden><span style={{ width: `${(r.paise / maxRev) * 100}%` }} /></span>
                <span className="num">{rupees(r.paise)}</span>
              </div>
            )) : <Empty title="No payments in this range" />}
            {invStatus.length > 0 && (
              <ul className="list" style={{ marginTop: 12 }}>
                {invStatus.map((i) => <li key={i.status}><span>{i.status.replace("_", " ")}</span><span className="num">{i.n} · {rupees(i.paise)}</span></li>)}
              </ul>
            )}
          </section>
        )}
      </div>
    </>
  );
}
