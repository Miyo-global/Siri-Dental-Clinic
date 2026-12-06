import Link from "next/link";
import { and, gte, inArray, lt, or, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireStaff } from "@/lib/admin/guard";
import { usesBlog } from "@/lib/permissions";
import { istDayKey, istMonthRange, monthGrid, shiftMonth, utcToIstLocal } from "@/lib/admin/ist";
import { Denied, PageHead, STATUS } from "../../_components/ui";

export const metadata = { title: "Editorial calendar", robots: { index: false, follow: false } };
const { posts } = schema;
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default async function Calendar({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const s = await requireStaff();
  if (!usesBlog(s.role)) return <Denied what="the blog studio" />;
  const raw = (await searchParams).m;
  const ym = raw && /^\d{4}-(0[1-9]|1[0-2])$/.test(raw) ? raw : utcToIstLocal(new Date()).slice(0, 7);
  const { from, to } = istMonthRange(ym);
  const rows = await db().select({ id: posts.id, title: posts.title, status: posts.status, scheduledFor: posts.scheduledFor, publishedAt: posts.publishedAt })
    .from(posts).where(and(inArray(posts.status, ["scheduled", "published"]), or(
      and(eq(posts.status, "scheduled"), gte(posts.scheduledFor, from), lt(posts.scheduledFor, to)),
      and(eq(posts.status, "published"), gte(posts.publishedAt, from), lt(posts.publishedAt, to)),
    )));
  const byDay = new Map<string, typeof rows>();
  for (const r of rows) {
    const at = r.status === "scheduled" ? r.scheduledFor : r.publishedAt;
    if (!at) continue;
    const k = istDayKey(at);
    byDay.set(k, [...(byDay.get(k) || []), r]);
  }
  const today = istDayKey(new Date());
  const label = new Date(`${ym}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
  return (
    <>
      <PageHead eyebrow="Planning" title="Editorial calendar" sub="Scheduled and published posts by day, in India time (IST)."
        actions={<nav className="row" aria-label="Month">
          <Link className="btn sm" href={`/admin/calendar?m=${shiftMonth(ym, -1)}`}>Previous</Link>
          <strong className="month">{label}</strong>
          <Link className="btn sm" href={`/admin/calendar?m=${shiftMonth(ym, 1)}`}>Next</Link>
        </nav>} />
      <div className="cal card flush" role="table" aria-label={`Posts in ${label}`}>
        <div className="cal-row head" role="row">{DAYS.map((d) => <div key={d} role="columnheader">{d}</div>)}</div>
        {Array.from({ length: 6 }, (_, w) => (
          <div className="cal-row" role="row" key={w}>
            {monthGrid(ym).slice(w * 7, w * 7 + 7).map((c) => (
              <div key={c.key} role="cell" className={`cal-cell ${c.inMonth ? "" : "out"} ${c.key === today ? "today" : ""}`}>
                <span className="day">{Number(c.key.slice(8))}</span>
                {(byDay.get(c.key) || []).map((p) => (
                  <Link key={p.id} href={`/admin/posts/${p.id}`} className={`cal-item tone-${STATUS[p.status].tone}`}>
                    <span aria-hidden>{STATUS[p.status].icon}</span><span className="sr-only">{STATUS[p.status].label}:</span> {p.title}
                  </Link>
                ))}
              </div>
            ))}
          </div>
        ))}
      </div>
    </>
  );
}
