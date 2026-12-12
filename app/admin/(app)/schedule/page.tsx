import Link from "next/link";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { can } from "@/lib/permissions";
import { requireStaff } from "@/lib/admin/guard";
import { istDayKey } from "@/lib/admin/ist";
import { addDays, apptStatus, hhmm, isDay, istDayRange, istParts, parseHours, SLOT_STEP, toMins } from "@/lib/crm/appointments";
import { Denied, Empty, PageHead } from "../../_components/ui";
import { bookingOptions, listAppointments } from "../appointments/query";
import { Board, type BoardVisit } from "./Board";

export const metadata = { title: "Schedule board", robots: { index: false, follow: false } };

type SP = { day?: string; branch?: string; by?: string };

export default async function SchedulePage({ searchParams }: { searchParams: Promise<SP> }) {
  const s = await requireStaff();
  if (!can(s.role, "appointments.view")) return <Denied what="the schedule" />;
  const sp = await searchParams;
  const today = istDayKey(new Date());
  const day = sp.day && isDay(sp.day) ? sp.day : today;
  const by = sp.by === "doctor" ? "doctor" : "chair";
  const opts = await bookingOptions(s);
  if (!opts.branches.length) return <Empty title="No branch to show">You are not assigned to a branch yet.</Empty>;
  const branchId = opts.branches.find((b) => b.id === Number(sp.branch))?.id ?? opts.branches[0]!.id;
  const [br] = await db().select({ hours: schema.branches.hours, chairs: schema.branches.chairs, name: schema.branches.name }).from(schema.branches).where(eq(schema.branches.id, branchId));
  const { open, close } = parseHours(br?.hours);
  const { from, to } = istDayRange(day);
  const rows = (await listAppointments(s, { from, to, branchId })).filter((a) => a.status !== "cancelled");
  const doctors = opts.doctors.filter((d) => !d.branchIds.length || d.branchIds.includes(branchId));
  const columns = by === "chair"
    ? [...Array.from({ length: br?.chairs ?? 3 }, (_, i) => ({ key: String(i + 1), label: `Chair ${i + 1}` })), { key: "", label: "No chair yet" }]
    : [...doctors.map((d) => ({ key: String(d.id), label: d.name })), { key: "", label: "No doctor" }];
  const visits: BoardVisit[] = rows.map((a) => {
    const st = apptStatus(a.status);
    return {
      id: a.id, name: a.name, time: istParts(a.startsAt).time, mins: Math.round((a.endsAt.getTime() - a.startsAt.getTime()) / 60000),
      col: by === "chair" ? (a.chair ? String(a.chair) : "") : (a.doctorId ? String(a.doctorId) : ""),
      sub: [a.treatment ?? a.reason, by === "chair" ? a.doctor : a.chair ? `Chair ${a.chair}` : null].filter(Boolean).join(" · "),
      status: st.label, movable: ["requested", "booked"].includes(a.status),
    };
  });
  const times: string[] = [];
  for (let m = open; m < close; m += SLOT_STEP) times.push(hhmm(m));
  const q = (o: Partial<SP>) => `/admin/schedule?${new URLSearchParams({ day, branch: String(branchId), by, ...o })}`;
  const label = new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));
  return (
    <>
      <PageHead eyebrow="Clinic" title="Schedule board" sub={`${br?.name}, ${label}. Drag a booked visit to another ${by === "chair" ? "chair" : "doctor"} or time.`} />
      <div className="card row-form" role="group" aria-label="Board controls">
        <nav className="seg" aria-label="Columns">
          <Link className="btn sm" href={q({ by: "chair" })} aria-current={by === "chair" ? "page" : undefined}>By chair</Link>
          <Link className="btn sm" href={q({ by: "doctor" })} aria-current={by === "doctor" ? "page" : undefined}>By doctor</Link>
        </nav>
        {opts.branches.length > 1 && <nav className="row" aria-label="Branch">{opts.branches.map((b) => <Link key={b.id} className="btn sm ghost" href={q({ branch: String(b.id) })} aria-current={b.id === branchId ? "page" : undefined}>{b.name}</Link>)}</nav>}
        <span className="row"><Link className="btn sm ghost" href={q({ day: addDays(day, -1) })}>Previous day</Link><Link className="btn sm ghost" href={q({ day: today })}>Today</Link><Link className="btn sm ghost" href={q({ day: addDays(day, 1) })}>Next day</Link></span>
      </div>
      <Board day={day} mode={by} columns={columns} times={times} visits={visits} editable={can(s.role, "appointments.edit")} step={SLOT_STEP} open={toMins(times[0] ?? "09:00")} />
    </>
  );
}
