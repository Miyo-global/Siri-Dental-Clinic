import Link from "next/link";
import { and, desc, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireStaff } from "@/lib/admin/guard";
import { can } from "@/lib/permissions";
import { istDayKey, formatIst } from "@/lib/admin/ist";
import { addDays, istDayRange, istParts, minutesBetween, durationLabel, weekStart, isDay, hhmm } from "@/lib/crm/appointments";
import { ActionForm } from "../../_components/ActionForm";
import { Denied, Empty, PageHead } from "../../_components/ui";
import { moveAppointment, removeFromWaitlist } from "../../_actions/appointments";
import { bookingOptions, listAppointments, pendingCounts, type ApptRow } from "./query";
import { ApptPill, MoveButtons, timeOf } from "./parts";
import css from "./calendar.module.css";

export const metadata = { title: "Appointments", robots: { index: false, follow: false } };

const VIEWS = [
  { id: "today", label: "Today" }, { id: "day", label: "Day" }, { id: "week", label: "Week" },
  { id: "requests", label: "Requests" }, { id: "waitlist", label: "Waitlist" },
] as const;
type View = (typeof VIEWS)[number]["id"];
type SP = { view?: string; day?: string; branch?: string; doctor?: string };

const dayLabel = (d: string, o: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short" }) =>
  new Intl.DateTimeFormat("en-IN", { ...o, timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));

export default async function AppointmentsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const s = await requireStaff();
  if (!can(s.role, "appointments.view")) return <Denied what="appointments" />;
  const sp = await searchParams;
  const today = istDayKey(new Date());
  const view: View = VIEWS.find((v) => v.id === sp.view)?.id ?? "today";
  const day = sp.day && isDay(sp.day) ? sp.day : today;
  const opts = await bookingOptions(s);
  const branchId = opts.branches.some((b) => b.id === Number(sp.branch)) ? Number(sp.branch) : opts.branches.length === 1 ? opts.branches[0]!.id : null;
  const doctorId = opts.doctors.some((d) => d.id === Number(sp.doctor)) ? Number(sp.doctor) : null;
  const counts = await pendingCounts(s);
  const editable = can(s.role, "appointments.edit");
  const keep = (over: Partial<SP>) => {
    const q = new URLSearchParams();
    const m = { view, day: day === today ? undefined : day, branch: branchId ? String(branchId) : undefined, doctor: doctorId ? String(doctorId) : undefined, ...over };
    for (const [k, v] of Object.entries(m)) if (v) q.set(k, v);
    return `/admin/appointments?${q}`;
  };
  const newHref = (extra: Record<string, string> = {}) => {
    const q = new URLSearchParams({ ...(branchId ? { branch: String(branchId) } : {}), ...(doctorId ? { doctor: String(doctorId) } : {}), ...extra });
    return `/admin/appointments/new?${q}`;
  };

  return (
    <>
      <PageHead eyebrow="Clinic" title="Appointments" sub="Times are India time (IST). Booked visits hold the doctor's time; walk-ins join the queue."
        actions={editable && <>
          <Link className="btn" href={newHref({ mode: "walkin" })}>Walk-in</Link>
          <Link className="btn primary" href={newHref({ day })}>New appointment</Link>
        </>} />
      <nav className="tabs" aria-label="Appointment views">
        {VIEWS.filter((v) => v.id !== "waitlist" || can(s.role, "patients.all")).map((v) => (
          <Link key={v.id} href={keep({ view: v.id })} aria-current={v.id === view ? "page" : undefined}>
            {v.label}{v.id === "requests" && counts.requests ? ` (${counts.requests})` : v.id === "waitlist" && counts.waitlist ? ` (${counts.waitlist})` : ""}
          </Link>
        ))}
      </nav>

      {(view === "day" || view === "week" || view === "today") && (
        <form className="filters card" role="search" aria-label="Filter appointments">
          <input type="hidden" name="view" value={view} />
          {view !== "today" && <label className="field"><span>{view === "week" ? "Week of" : "Date"}</span><input type="date" name="day" defaultValue={day} /></label>}
          {opts.branches.length > 1 && (
            <label className="field"><span>Branch</span>
              <select name="branch" defaultValue={branchId ?? ""}><option value="">All branches</option>{opts.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
            </label>
          )}
          {opts.doctors.length > 1 && (
            <label className="field"><span>Doctor</span>
              <select name="doctor" defaultValue={doctorId ?? ""}><option value="">All doctors</option>{opts.doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
            </label>
          )}
          <button className="btn">Show</button>
          {view !== "today" && <span className="row">
            <Link className="btn sm ghost" href={keep({ day: addDays(day, view === "week" ? -7 : -1) })}>Previous</Link>
            <Link className="btn sm ghost" href={keep({ day: undefined })}>Today</Link>
            <Link className="btn sm ghost" href={keep({ day: addDays(day, view === "week" ? 7 : 1) })}>Next</Link>
          </span>}
        </form>
      )}

      {view === "today" && <TodayQueue s={s} today={today} branchId={branchId} doctorId={doctorId} editable={editable} />}
      {view === "day" && <DayList s={s} day={day} today={today} branchId={branchId} doctorId={doctorId} editable={editable} newHref={newHref} />}
      {view === "week" && <WeekGrid s={s} day={day} today={today} branchId={branchId} doctorId={doctorId} editable={editable} newHref={newHref} keep={keep} />}
      {view === "requests" && <Requests s={s} today={today} doctors={opts.doctors} editable={editable} />}
      {view === "waitlist" && (can(s.role, "patients.all") ? <Waitlist /> : <Denied what="the waitlist" inline />)}
    </>
  );
}

type Ctx = { s: Awaited<ReturnType<typeof requireStaff>>; today: string; branchId: number | null; doctorId: number | null; editable: boolean };

function Who({ a }: { a: ApptRow }) {
  return (
    <>
      {a.patientId ? <Link href={`/admin/patients/${a.patientId}`} className="strong">{a.name}</Link> : <span className="strong">{a.name}</span>}
      {a.code ? <span className="meta"> {a.code}</span> : a.leadId ? <span className="meta"> lead</span> : null}
    </>
  );
}

async function TodayQueue({ s, today, branchId, doctorId, editable }: Ctx) {
  const now = new Date();
  const rows = await listAppointments(s, { ...istDayRange(today), branchId, doctorId });
  const cols = [
    { id: "booked", title: "Expected", items: rows.filter((r) => r.status === "booked" || r.status === "requested") },
    { id: "arrived", title: "Waiting", items: rows.filter((r) => r.status === "arrived").sort((a, b) => +(a.arrivedAt ?? 0) - +(b.arrivedAt ?? 0)) },
    { id: "in_chair", title: "In chair", items: rows.filter((r) => r.status === "in_chair") },
    { id: "completed", title: "Done", items: rows.filter((r) => r.status === "completed") },
  ];
  const off = rows.filter((r) => r.status === "cancelled" || r.status === "no_show");
  return (
    <>
      <section className="kpis" aria-label="Today so far">
        <div className="card kpi"><span className="eyebrow">Booked today</span><strong>{rows.filter((r) => r.kind === "booked" && r.status !== "cancelled").length}</strong><span className="meta">{rows.filter((r) => r.kind === "walk_in").length} walk-ins</span></div>
        <div className="card kpi"><span className="eyebrow">Waiting now</span><strong>{cols[1]!.items.length}</strong><span className="meta">{cols[1]!.items[0]?.arrivedAt ? `Longest ${durationLabel(minutesBetween(cols[1]!.items[0].arrivedAt))}` : "Nobody waiting"}</span></div>
        <div className="card kpi"><span className="eyebrow">Finished</span><strong>{cols[3]!.items.length}</strong><span className="meta">Visits done today</span></div>
        <div className="card kpi"><span className="eyebrow">No-shows and cancelled</span><strong>{off.length}</strong><span className="meta">Today</span></div>
      </section>
      <div className={`kanban ${css.queue}`} tabIndex={0} role="region" aria-label="Appointments by status">
        {cols.map((c) => (
          <section key={c.id} className="col" aria-labelledby={`q-${c.id}`}>
            <h2 id={`q-${c.id}`}>{c.title}<span className="count">{c.items.length}</span></h2>
            {c.items.length ? (
              <ul>
                {c.items.map((a) => {
                  const late = a.status === "booked" && a.startsAt.getTime() < now.getTime() - 10 * 60000;
                  return (
                    <li key={a.id} className="kcard">
                      <span><Who a={a} /></span>
                      <span className="meta">
                        <Link href={`/admin/appointments/${a.id}`}>{a.kind === "walk_in" ? "Walk-in" : timeOf(a.startsAt)}</Link>
                        {a.doctor ? ` · ${a.doctor}` : " · Any doctor"}{a.treatment || a.reason ? ` · ${a.treatment ?? a.reason}` : ""}
                        {branchSuffix(a.branch, branchId)}
                      </span>
                      {a.status === "arrived" && a.arrivedAt && <span className={`${css.wait}${minutesBetween(a.arrivedAt) > 20 ? ` ${css.late}` : ""}`}>Waiting {durationLabel(minutesBetween(a.arrivedAt))}</span>}
                      {a.status === "in_chair" && a.seatedAt && <span className={css.wait}>In chair {durationLabel(minutesBetween(a.seatedAt))}</span>}
                      {late && <span className={`${css.wait} ${css.late}`}>Late by {durationLabel(minutesBetween(a.startsAt))}</span>}
                      {a.status === "requested" && <ApptPill status="requested" />}
                      {editable && <MoveButtons id={a.id} status={a.status} startsAt={a.startsAt} today={today} now={now} withCancel={a.status !== "completed"} />}
                    </li>
                  );
                })}
              </ul>
            ) : <p className="meta empty-col">{c.id === "booked" ? "No more visits expected." : c.id === "arrived" ? "Nobody waiting." : c.id === "in_chair" ? "Chairs are free." : "Nothing finished yet."}</p>}
          </section>
        ))}
      </div>
    </>
  );
}
const branchSuffix = (branch: string, branchId: number | null) => (branchId ? "" : ` · ${branch}`);

async function DayList({ s, day, today, branchId, doctorId, editable, newHref }: Ctx & { day: string; newHref: (x?: Record<string, string>) => string }) {
  const rows = await listAppointments(s, { ...istDayRange(day), branchId, doctorId });
  return (
    <section className="card flush" aria-label={`Appointments on ${dayLabel(day, { dateStyle: "full" })}`}>
      <div className={css.toolbar}><h2>{dayLabel(day, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</h2><span className="meta">{rows.length} visit{rows.length === 1 ? "" : "s"}</span></div>
      {rows.length === 0 ? (
        <Empty title="No visits this day">{editable && <Link href={newHref({ day })}>Book one</Link>}</Empty>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th scope="col">Time</th><th scope="col">Patient</th><th scope="col">Doctor</th>{!branchId && <th scope="col">Branch</th>}<th scope="col">For</th><th scope="col">Status</th>{editable && <th scope="col">Next step</th>}</tr></thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.id}>
                  <td className="nowrap"><Link href={`/admin/appointments/${a.id}`} className="strong">{a.kind === "walk_in" ? "Walk-in" : timeOf(a.startsAt)}</Link><div className="meta">{a.kind === "walk_in" ? timeOf(a.startsAt) : `to ${timeOf(a.endsAt)}`}</div></td>
                  <td><Who a={a} />{a.phone && <div className="meta"><a href={`tel:${a.phone}`}>{a.phone}</a></div>}</td>
                  <td>{a.doctor ?? <span className="meta">Any doctor</span>}</td>
                  {!branchId && <td className="meta">{a.branch}</td>}
                  <td className="meta">{a.treatment ?? a.reason ?? ""}</td>
                  <td><ApptPill status={a.status} /></td>
                  {editable && <td><MoveButtons id={a.id} status={a.status} startsAt={a.startsAt} today={today} /></td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

const HOURS = Array.from({ length: 12 }, (_, i) => 9 + i);

async function WeekGrid({ s, day, today, branchId, doctorId, editable, newHref, keep }: Ctx & { day: string; newHref: (x?: Record<string, string>) => string; keep: (o: Partial<SP>) => string }) {
  const start = weekStart(day);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const rows = await listAppointments(s, { from: istDayRange(start).from, to: istDayRange(addDays(start, 7)).from, branchId, doctorId });
  const cell = new Map<string, ApptRow[]>();
  for (const a of rows) {
    const { day: d, time } = istParts(a.startsAt);
    const h = Math.min(20, Math.max(9, Number(time.slice(0, 2))));
    const k = `${d} ${h}`;
    cell.set(k, [...(cell.get(k) ?? []), a]);
  }
  return (
    <section className="card flush">
      <div className={css.toolbar}><h2>Week of {dayLabel(start, { day: "numeric", month: "long", year: "numeric" })}</h2><span className="meta">{rows.filter((r) => r.status !== "cancelled").length} visits. Pick an empty slot to book it.</span></div>
      <div className={css.week} role="grid" aria-label={`Week of ${dayLabel(start)}`}>
        <div className={css.corner} />
        {days.map((d) => <div key={d} className={`${css.dayHead}${d === today ? ` ${css.today}` : ""}`} role="columnheader"><Link href={keep({ view: "day", day: d })}>{dayLabel(d)}</Link></div>)}
        {HOURS.map((h) => (
          <div key={h} className={css.rowWrap} role="row">
            <div className={css.hour} role="rowheader">{h % 12 || 12} {h >= 12 ? "PM" : "AM"}</div>
            {days.map((d) => {
              const items = cell.get(`${d} ${h}`) ?? [];
              const slotTime = h === 9 ? "09:30" : hhmm(h * 60);
              const past = istDayRange(d).from.getTime() + (h + 1) * 36e5 < Date.now();
              return (
                <div key={d} className={css.cell} role="gridcell">
                  {editable && !past && <Link className={css.add} href={newHref({ day: d, time: slotTime })}><span className="sr-only">Book {dayLabel(d)} at {slotTime}</span></Link>}
                  {items.map((a) => (
                    <Link key={a.id} href={`/admin/appointments/${a.id}`} className={css.item} data-status={a.status} title={`${timeOf(a.startsAt)} ${a.name}${a.doctor ? `, ${a.doctor}` : ""}`}>
                      {timeOf(a.startsAt)} {a.name}<span className="sr-only">, {a.status}</span>
                    </Link>
                  ))}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </section>
  );
}

async function Requests({ s, today, doctors, editable }: Omit<Ctx, "branchId" | "doctorId"> & { doctors: { id: number; name: string; branchIds: number[] }[] }) {
  const rows = await listAppointments(s, { from: istDayRange(addDays(today, -30)).from, to: istDayRange(addDays(today, 120)).from, status: ["requested"] });
  if (!rows.length) return <div className="card"><Empty title="No requests waiting">Visits asked for on the website appear here for you to confirm.</Empty></div>;
  return (
    <div className="table-wrap card flush">
      <table className="table">
        <thead><tr><th scope="col">Asked for</th><th scope="col">Person</th><th scope="col">Branch</th><th scope="col">For</th>{editable && <th scope="col">Confirm with a doctor</th>}</tr></thead>
        <tbody>
          {rows.map((a) => {
            const docs = doctors.filter((d) => !d.branchIds.length || d.branchIds.includes(a.branchId));
            return (
              <tr key={a.id}>
                <td className="nowrap"><Link href={`/admin/appointments/${a.id}`} className="strong">{dayLabel(istParts(a.startsAt).day)}, {timeOf(a.startsAt)}</Link>{a.startsAt < new Date() && <div className="meta tone-warning">Time has passed: move it</div>}</td>
                <td><Who a={a} />{a.phone && <div className="meta"><a href={`tel:${a.phone}`}>{a.phone}</a></div>}</td>
                <td className="meta">{a.branch}</td>
                <td className="meta">{a.treatment ?? a.reason ?? ""}</td>
                {editable && (
                  <td>
                    <ActionForm action={moveAppointment} success="Visit confirmed." className={css.inline} label={`Confirm visit ${a.id}`}>
                      <input type="hidden" name="id" value={a.id} />
                      <input type="hidden" name="to" value="booked" />
                      <label className="field"><span className="sr-only">Doctor</span>
                        <select name="doctorId" defaultValue=""><option value="">Any doctor</option>{docs.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
                      </label>
                      <button className="btn sm primary">Confirm</button>
                      <Link className="btn sm ghost" href={`/admin/appointments/${a.id}`}>Move or cancel</Link>
                    </ActionForm>
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

async function Waitlist() {
  const { waitlist, branches, doctors, treatments, patients } = schema;
  const rows = await db().select({ w: waitlist, branch: branches.name, doctor: doctors.name, treatment: treatments.name, code: patients.code })
    .from(waitlist).leftJoin(branches, eq(branches.id, waitlist.branchId)).leftJoin(doctors, eq(doctors.id, waitlist.doctorId))
    .leftJoin(treatments, eq(treatments.id, waitlist.treatmentId)).leftJoin(patients, eq(patients.id, waitlist.patientId))
    .where(and(eq(waitlist.status, "waiting"))).orderBy(desc(waitlist.createdAt)).limit(200);
  return (
    <>
      <p className="row"><Link className="btn primary" href="/admin/appointments/new?mode=waitlist">Add to waitlist</Link><span className="meta">When a slot frees up, book the person straight from here.</span></p>
      {rows.length === 0 ? <div className="card"><Empty title="Nobody on the waitlist" /></div> : (
        <div className="table-wrap card flush">
          <table className="table">
            <thead><tr><th scope="col">Person</th><th scope="col">Wants</th><th scope="col">When</th><th scope="col">Added</th><th scope="col">Actions</th></tr></thead>
            <tbody>
              {rows.map(({ w, branch, doctor, treatment, code }) => (
                <tr key={w.id}>
                  <td>{w.patientId ? <Link href={`/admin/patients/${w.patientId}`} className="strong">{w.name}</Link> : w.leadId ? <Link href={`/admin/leads/${w.leadId}`} className="strong">{w.name}</Link> : <span className="strong">{w.name}</span>}
                    <div className="meta">{code ?? ""} {w.phone && <a href={`tel:${w.phone}`}>{w.phone}</a>}</div></td>
                  <td className="meta">{[treatment, doctor, branch].filter(Boolean).join(" · ") || "Any"}{w.note && <div>{w.note}</div>}</td>
                  <td className="meta">{w.earliest || w.latest ? `${w.earliest ?? "now"} to ${w.latest ?? "any time"}` : "Any date"}{w.preferred !== "any" ? `, ${w.preferred}` : ""}</td>
                  <td className="meta">{formatIst(w.createdAt)}</td>
                  <td>
                    <div className={css.actions}>
                      <Link className="btn sm primary" href={`/admin/appointments/new?waitlist=${w.id}`}>Book</Link>
                      <ActionForm action={removeFromWaitlist} success="Taken off the waitlist." confirm={`Take ${w.name} off the waitlist?`} hideClosest="tr" label={`Remove ${w.name} from the waitlist`}>
                        <input type="hidden" name="id" value={w.id} />
                        <button className="btn sm ghost">Remove</button>
                      </ActionForm>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
