import Link from "next/link";
import { desc, eq, gte, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { can } from "@/lib/permissions";
import { requireStaff } from "@/lib/admin/guard";
import { formatIst, istDayKey, istLocalToUtc } from "@/lib/admin/ist";
import { LEAD_SOURCES, LEAD_STAGES, initials, sourceLabel, stageLabel, rupees } from "@/lib/crm/format";
import { ago, leadWhere, type LeadFilter } from "@/lib/crm/leads";
import { bulkLeads, setStage } from "../../_actions/leads";
import { ActionForm } from "../../_components/ActionForm";
import { Denied, Empty, PageHead, Pill } from "../../_components/ui";
import css from "./leads.module.css";
import { DragCard, DropCol } from "./Dnd";

export const metadata = { title: "Leads", robots: { index: false, follow: false } };

const { leads, user } = schema;
const PER = 25;
const PER_COL = 40;
type SP = LeadFilter & { view?: string; page?: string };

const toneOf = (stage: string) => LEAD_STAGES.find((s) => s.id === stage)?.tone ?? "neutral";

export default async function LeadsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const s = await requireStaff();
  if (!can(s.role, "leads.view")) return <Denied what="leads" />;
  const sp = await searchParams;
  const view = sp.view === "table" ? "table" : "board";
  const canEdit = can(s.role, "leads.edit");

  const today = istLocalToUtc(`${istDayKey(new Date())}T00:00`);
  const month = istLocalToUtc(`${istDayKey(new Date()).slice(0, 7)}-01T00:00`);

  const [[stats], [top], staffAll] = await Promise.all([
    db().select({
      newToday: sql<number>`count(*) filter (where ${leads.createdAt} >= ${today.toISOString()}::timestamptz)::int`,
      open: sql<number>`count(*) filter (where ${leads.stage} not in ('won','lost'))::int`,
      monthCreated: sql<number>`count(*) filter (where ${leads.createdAt} >= ${month.toISOString()}::timestamptz)::int`,
      monthWon: sql<number>`count(*) filter (where ${leads.createdAt} >= ${month.toISOString()}::timestamptz and ${leads.stage} = 'won')::int`,
    }).from(leads),
    db().select({ source: leads.source, n: sql<number>`count(*)::int` }).from(leads).where(gte(leads.createdAt, month)).groupBy(leads.source).orderBy(desc(sql`count(*)`)).limit(1),
    db().select({ id: user.id, name: user.name, role: user.role }).from(user).where(eq(user.active, true)).orderBy(user.name),
  ]);
  const staff = staffAll.filter((u) => can(u.role, "leads.edit"));
  const rate = stats.monthCreated ? Math.round((stats.monthWon / stats.monthCreated) * 100) : 0;

  const tabs = (
    <nav className="tabs-nav" aria-label="Lead views">
      <Link href="/admin/leads?view=board" aria-current={view === "board" ? "page" : undefined}>Pipeline</Link>
      <Link href="/admin/leads?view=table" aria-current={view === "table" ? "page" : undefined}>Table</Link>
      <Link href="/admin/leads/dashboard">Dashboard</Link>
    </nav>
  );

  return (
    <>
      <PageHead eyebrow="CRM" title="Leads" sub="Every enquiry from the website, WhatsApp, calls, listings and referrals."
        actions={canEdit && <Link href="/admin/leads/new" className="btn primary">Add lead</Link>} />
      <section className="kpis" aria-label="Lead summary">
        <div className="card kpi"><span className="eyebrow">New today</span><strong>{stats.newToday}</strong></div>
        <div className="card kpi"><span className="eyebrow">Open leads</span><strong>{stats.open}</strong></div>
        <div className="card kpi"><span className="eyebrow">Conversion this month</span><strong>{rate}%</strong><span className="meta">{stats.monthWon} of {stats.monthCreated} became patients</span></div>
        <div className="card kpi"><span className="eyebrow">Top source this month</span><strong>{top ? sourceLabel(top.source) : "None yet"}</strong>{top && <span className="meta">{top.n} lead{top.n === 1 ? "" : "s"}</span>}</div>
      </section>
      {tabs}
      {view === "board" ? <Board canEdit={canEdit} staff={staff} /> : <Table sp={sp} staff={staff} canEdit={canEdit} />}
    </>
  );
}

async function Board({ canEdit, staff }: { canEdit: boolean; staff: { id: string; name: string }[] }) {
  const rows = await db().select({
    id: leads.id, name: leads.name, source: leads.source, service: leads.service, stage: leads.stage, touches: leads.touches,
    createdAt: leads.createdAt, assignedTo: leads.assignedTo,
  }).from(leads)
    .where(sql`${leads.stage} not in ('won','lost') or ${leads.updatedAt} > now() - interval '30 days'`)
    .orderBy(desc(leads.createdAt)).limit(800);
  const names = new Map(staff.map((u) => [u.id, u.name]));

  return (
    <div className={`kanban ${css.board}`}>
      {LEAD_STAGES.map((st) => {
        const col = rows.filter((r) => r.stage === st.id);
        return (
          <DropCol key={st.id} stage={st.id} label={st.label} enabled={canEdit}>
            <h2 id={`col-${st.id}`}>{st.label}<span className="count">{col.length}</span></h2>
            {(st.id === "won" || st.id === "lost") && <p className="meta">Last 30 days</p>}
            <ul>
              {col.slice(0, PER_COL).map((l) => {
                const who = l.assignedTo ? names.get(l.assignedTo) : null;
                return (
                  <DragCard key={l.id} id={l.id} stage={l.stage} enabled={canEdit} className={`kcard ${css.card}`}>
                    <Link href={`/admin/leads/${l.id}`}>{l.name}</Link>
                    <span className="meta">{sourceLabel(l.source)}{l.service ? ` · ${l.service}` : ""}</span>
                    <div className={css.foot}>
                      <span>{ago(l.createdAt)}{l.touches > 1 ? ` · ${l.touches} touches` : ""}</span>
                      {who ? <span className={`avatar ${css.tiny}`} title={`Assigned to ${who}`} aria-label={`Assigned to ${who}`}>{initials(who)}</span> : <span>Unassigned</span>}
                    </div>
                    {canEdit && (
                      <ActionForm action={setStage} success="Stage updated." className={css.move} label={`Move ${l.name}`}>
                        <input type="hidden" name="id" value={l.id} />
                        <label className="sr-only" htmlFor={`stage-${l.id}`}>Stage for {l.name}</label>
                        <select id={`stage-${l.id}`} name="stage" defaultValue={l.stage}>
                          {LEAD_STAGES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
                        </select>
                        <button className="btn sm">Move</button>
                      </ActionForm>
                    )}
                  </DragCard>
                );
              })}
            </ul>
            {col.length > PER_COL && <Link className={css.more} href={`/admin/leads?view=table&stage=${st.id}`}>{col.length - PER_COL} more in the table</Link>}
          </DropCol>
        );
      })}
    </div>
  );
}

async function Table({ sp, staff, canEdit }: { sp: SP; staff: { id: string; name: string }[]; canEdit: boolean }) {
  const page = Math.max(1, Number(sp.page) || 1);
  const where = leadWhere(sp);
  const [rows, [{ n }]] = await Promise.all([
    db().select({
      id: leads.id, name: leads.name, phone: leads.phone, email: leads.email, source: leads.source, service: leads.service, stage: leads.stage,
      utm: leads.utm, valuePaise: leads.valuePaise, touches: leads.touches, createdAt: leads.createdAt, assignee: user.name,
    }).from(leads).leftJoin(user, eq(user.id, leads.assignedTo)).where(where).orderBy(desc(leads.createdAt)).limit(PER).offset((page - 1) * PER),
    db().select({ n: sql<number>`count(*)::int` }).from(leads).where(where),
  ]);
  const pages = Math.max(1, Math.ceil(n / PER));
  const filters = Object.entries(sp).filter(([k, v]) => v && k !== "page" && k !== "view") as [string, string][];
  const qs = new URLSearchParams(filters).toString();
  const pageHref = (p: number) => `/admin/leads?view=table&${qs ? `${qs}&` : ""}page=${p}`;

  return (
    <>
      <form className="filters card" role="search" aria-label="Filter leads">
        <input type="hidden" name="view" value="table" />
        <label className="field"><span>Search name, phone or email</span><input name="q" type="search" defaultValue={sp.q} /></label>
        <label className="field"><span>Source</span>
          <select name="source" defaultValue={sp.source || ""}><option value="">Any</option>{LEAD_SOURCES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select>
        </label>
        <label className="field"><span>Stage</span>
          <select name="stage" defaultValue={sp.stage || ""}><option value="">Any</option>{LEAD_STAGES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select>
        </label>
        <label className="field"><span>Assigned to</span>
          <select name="assignee" defaultValue={sp.assignee || ""}><option value="">Anyone</option><option value="none">Unassigned</option>{staff.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
        </label>
        <label className="field"><span>From</span><input name="from" type="date" defaultValue={sp.from} /></label>
        <label className="field"><span>To</span><input name="to" type="date" defaultValue={sp.to} /></label>
        <label className="field"><span>Campaign</span><input name="campaign" defaultValue={sp.campaign} /></label>
        <button className="btn">Apply</button>
        {qs && <Link className="btn ghost" href="/admin/leads?view=table">Clear</Link>}
      </form>
      <div className="row between">
        <p className="meta">{n} lead{n === 1 ? "" : "s"}</p>
        <div className="row">
          <a className="btn sm" href={`/admin/leads/export?format=csv${qs ? `&${qs}` : ""}`}>Export CSV</a>
          <a className="btn sm" href={`/admin/leads/export?format=xlsx${qs ? `&${qs}` : ""}`}>Export XLSX</a>
        </div>
      </div>
      {rows.length === 0 ? (
        <div className="card"><Empty title={qs ? "No leads match these filters" : "No leads yet"}>{qs ? <Link href="/admin/leads?view=table">Clear filters</Link> : "Website forms, the chatbot and connectors will add leads here."}</Empty></div>
      ) : (
        <ActionForm action={bulkLeads} success="Leads updated." label="Bulk update leads">
        <div className="table-wrap card flush" tabIndex={0} role="region" aria-label="Leads table">
          <table className="table">
            <thead><tr>{canEdit && <th scope="col"><span className="sr-only">Select</span></th>}<th scope="col">Name</th><th scope="col">Source</th><th scope="col">Service</th><th scope="col">Stage</th><th scope="col">Assigned</th><th scope="col">Campaign</th><th scope="col" className="num">Value</th><th scope="col">Created</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  {canEdit && <td><input type="checkbox" name="ids" value={r.id} aria-label={`Select ${r.name}`} /></td>}
                  <td><Link href={`/admin/leads/${r.id}`} className="strong">{r.name}</Link><div className="meta">{r.phone || r.email}</div></td>
                  <td>{sourceLabel(r.source)}</td>
                  <td>{r.service || "None"}</td>
                  <td><Pill tone={toneOf(r.stage)} icon="•">{stageLabel(r.stage)}</Pill>{r.touches > 1 && <div className="meta">{r.touches} touches</div>}</td>
                  <td>{r.assignee || "Unassigned"}</td>
                  <td>{r.utm.campaign || ""}</td>
                  <td className="num">{r.valuePaise ? rupees(r.valuePaise) : ""}</td>
                  <td className="meta">{formatIst(r.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {canEdit && (
          <div className="card row-form" role="group" aria-label="With selected leads">
            <label className="field"><span>With selected</span><select name="op" defaultValue="stage"><option value="stage">Move to stage</option><option value="assign">Assign to</option></select></label>
            <label className="field"><span>Stage</span><select name="stage" defaultValue="contacted">{LEAD_STAGES.filter((x) => x.id !== "lost").map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></label>
            <label className="field"><span>Person</span><select name="userId" defaultValue=""><option value="">Nobody</option>{staff.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
            <button className="btn">Apply to selected</button>
          </div>
        )}
        </ActionForm>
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
