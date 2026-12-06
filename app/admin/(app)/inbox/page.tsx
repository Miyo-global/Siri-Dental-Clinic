import Link from "next/link";
import { fillTemplate } from "@/lib/crm/consent";
import { asc, eq, inArray, or, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { can } from "@/lib/permissions";
import { requireStaff } from "@/lib/admin/guard";
import { formatIst } from "@/lib/admin/ist";
import { ago } from "@/lib/crm/leads";
import { Denied, Empty, PageHead } from "../../_components/ui";
import { MarkRead, ReplyForm } from "./InboxClient";
import { draftReply } from "@/lib/crm/assist";

export const metadata = { title: "Inbox", robots: { index: false, follow: false } };

const { leads, patients, messages, user } = schema;
const CHANNELS: Record<string, string> = {
  whatsapp: "WhatsApp", sms: "SMS", email: "Email", voice: "Call", web: "Website", instagram: "Instagram", facebook: "Facebook", note: "Note",
};
const STATUS: Record<string, string> = { sent: "sent", skipped: "not sent, connector not set up", failed: "failed", logged: "saved", received: "received" };
type SP = { lead?: string; patient?: string; q?: string; channel?: string };
type Conv = { kind: "l" | "p"; id: number; name: string | null; last_at: string; unread: number; last_body: string; last_channel: string };

export default async function InboxPage({ searchParams }: { searchParams: Promise<SP> }) {
  const s = await requireStaff();
  if (!can(s.role, "inbox.use")) return <Denied what="the inbox" />;
  const sp = await searchParams;
  const channel = sp.channel && sp.channel in CHANNELS ? sp.channel : null;
  const q = sp.q?.trim().replace(/[%_\\]/g, "").slice(0, 80) || null;

  const res = await db().execute(sql`
    select c.kind, c.id, coalesce(p.name, l.name) as name, c.last_at, c.unread, c.last_body, c.last_channel
    from (
      select case when m.patient_id is not null then 'p' else 'l' end as kind, coalesce(m.patient_id, m.lead_id) as id,
        max(m.created_at) as last_at,
        (count(*) filter (where m.direction = 'in' and m.read_at is null))::int as unread,
        (array_agg(m.body order by m.created_at desc))[1] as last_body,
        (array_agg(m.channel order by m.created_at desc))[1] as last_channel
      from messages m
      where (m.lead_id is not null or m.patient_id is not null) ${channel ? sql`and m.channel = ${channel}` : sql``}
      group by 1, 2
    ) c
    left join patients p on c.kind = 'p' and p.id = c.id
    left join leads l on c.kind = 'l' and l.id = c.id
    ${q ? sql`where coalesce(p.name, l.name) ilike ${`%${q}%`} or coalesce(p.phone, l.phone) like ${`%${q.replace(/\s/g, "")}%`}` : sql``}
    order by c.last_at desc
    limit 100`);
  const convs = ((res as unknown as { rows?: Conv[] }).rows ?? (res as unknown as Conv[]));

  const kind = sp.patient ? "patient" : sp.lead ? "lead" : null;
  const tid = Number(sp.patient || sp.lead);
  const open = kind && Number.isInteger(tid) && tid > 0 ? await loadThread(kind, tid) : null;
  const canned = open ? await db().select({ id: schema.templates.id, name: schema.templates.name, body: schema.templates.body }).from(schema.templates).where(eq(schema.templates.active, true)).orderBy(schema.templates.name) : [];
  const filterQs = new URLSearchParams(Object.entries({ q: sp.q, channel: sp.channel }).filter(([, v]) => v) as [string, string][]).toString();
  const href = (c: Conv) => `/admin/inbox?${c.kind === "p" ? "patient" : "lead"}=${c.id}${filterQs ? `&${filterQs}` : ""}`;

  return (
    <>
      <PageHead eyebrow="CRM" title="Inbox" sub="One thread per lead or patient across WhatsApp, SMS, email, calls and the website." />
      <form className="filters card" role="search" aria-label="Filter conversations">
        {kind && <input type="hidden" name={kind} value={tid} />}
        <label className="field"><span>Search name or phone</span><input name="q" type="search" defaultValue={sp.q} /></label>
        <label className="field"><span>Channel</span>
          <select name="channel" defaultValue={channel ?? ""}><option value="">All channels</option>{Object.entries(CHANNELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        </label>
        <button className="btn">Apply</button>
        {filterQs && <Link className="btn ghost" href="/admin/inbox">Clear</Link>}
      </form>
      <div className="card flush inbox">
        <nav aria-label="Conversations">
          {convs.length === 0 && <p className="meta" style={{ padding: 16 }}>{filterQs ? "No conversations match." : "No messages yet."}</p>}
          {convs.map((c) => {
            const current = (c.kind === "p" && kind === "patient" && c.id === tid) || (c.kind === "l" && kind === "lead" && c.id === tid);
            return (
              <Link key={`${c.kind}${c.id}`} href={href(c)} aria-current={current ? "page" : undefined}>
                <span className="row between">
                  <strong>{c.name || "Unknown"}</strong>
                  <span className="meta">{ago(c.last_at)}</span>
                </span>
                <span className="meta">{c.last_body.length > 90 ? `${c.last_body.slice(0, 90)}…` : c.last_body}</span>
                <span className="row">
                  <span className="badge tone-neutral">{CHANNELS[c.last_channel] ?? c.last_channel}</span>
                  <span className="meta">{c.kind === "p" ? "Patient" : "Lead"}</span>
                  {c.unread > 0 && <span className="badge tone-info" aria-label={`${c.unread} unread`}>{c.unread} new</span>}
                </span>
              </Link>
            );
          })}
        </nav>
        <section aria-label="Conversation">
          {!open ? (
            <Empty title={kind ? "Conversation not found" : "Pick a conversation"}>Choose one on the left to read and reply.</Empty>
          ) : (
            <>
              {open.unread > 0 && <MarkRead kind={open.kind} id={open.id} />}
              <div className="row between">
                <div>
                  <h2>{open.name}</h2>
                  <p className="meta">{[open.phone, open.email].filter(Boolean).join(" · ") || "No contact details"}</p>
                </div>
                {open.kind === "lead"
                  ? can(s.role, "leads.view") && <Link className="btn sm" href={`/admin/leads/${open.id}`}>Open lead</Link>
                  : can(s.role, "patients.view") && <Link className="btn sm" href={`/admin/patients/${open.id}`}>Open patient</Link>}
              </div>
              {open.thread.length === 0 ? <p className="meta">No messages yet. Start the conversation below.</p> : (
                <div className="thread" aria-live="polite">
                  {open.thread.map(({ m, author }) => (
                    <div key={m.id} className={`bubble${m.direction === "out" ? " out" : ""}`}>
                      {m.body}
                      <div className="meta">{CHANNELS[m.channel] ?? m.channel} · {formatIst(m.createdAt)}{m.direction === "out" ? ` · ${STATUS[m.status] ?? m.status}` : ""}{author ? ` · ${author}` : ""}</div>
                    </div>
                  ))}
                </div>
              )}
              <ReplyForm kind={open.kind} id={open.id} hasPhone={!!open.phone} hasEmail={!!open.email}
                canned={canned.map((t) => ({ id: t.id, name: t.name, body: fillTemplate(t.body, open.name.replace(/^QA-TEST\s+/i, "")) }))}
                draft={draftReply([...open.thread].reverse().find(({ m }) => m.direction === "in")?.m.body, open.name)} />
            </>
          )}
        </section>
      </div>
    </>
  );
}

async function loadThread(kind: "lead" | "patient", id: number) {
  const [who] = kind === "lead"
    ? await db().select({ name: leads.name, phone: leads.phone, email: leads.email }).from(leads).where(eq(leads.id, id))
    : await db().select({ name: patients.name, phone: patients.phone, email: patients.email }).from(patients).where(eq(patients.id, id));
  if (!who) return null;
  const where = kind === "lead"
    ? eq(messages.leadId, id)
    : or(eq(messages.patientId, id), inArray(messages.leadId, db().select({ id: leads.id }).from(leads).where(eq(leads.patientId, id))));
  const thread = await db().select({ m: messages, author: user.name }).from(messages).leftJoin(user, eq(user.id, messages.authorUserId))
    .where(where).orderBy(asc(messages.createdAt)).limit(500);
  const unread = thread.filter(({ m }) => m.direction === "in" && !m.readAt).length;
  return { kind, id, ...who, thread, unread };
}
