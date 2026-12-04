import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireStaff } from "@/lib/admin/guard";
import { can } from "@/lib/permissions";
import { istDayKey } from "@/lib/admin/ist";
import { Denied, PageHead } from "../../_components/ui";
import { SoonButton } from "../../_components/Soon";
import css from "./calendar.module.css";

export const metadata = { title: "Calendar", robots: { index: false, follow: false } };

const TABS = [
  { id: "calendar", label: "Calendar" }, { id: "checkin", label: "Check-in" }, { id: "walkin", label: "Walk-in" }, { id: "waitlist", label: "Waitlist" },
] as const;
const HOURS = ["9:30", "10:30", "11:30", "12:30", "1:30", "2:30", "3:30", "4:30", "5:30", "6:30", "7:30", "8:30"];

/** Booking is out of scope: this is the shell. Every action toasts Coming soon and nothing is written. */
export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const s = await requireStaff();
  if (!can(s.role, "crm.view")) return <Denied what="the calendar" />;
  const sp = await searchParams;
  const tab = TABS.find((t) => t.id === sp.tab)?.id ?? "calendar";
  const docs = await db().select({ id: schema.doctors.id, name: schema.doctors.name }).from(schema.doctors).where(eq(schema.doctors.active, true)).orderBy(asc(schema.doctors.name));
  const start = new Date();
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start.getTime() + i * 864e5);
    return { key: istDayKey(d), label: new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" }).format(d) };
  });
  return (
    <>
      <PageHead eyebrow="Clinic" title="Calendar" sub="Online booking is coming soon. Booking requests from the website arrive as leads in the meantime."
        actions={<SoonButton what="appointments" className="btn primary">New appointment</SoonButton>} />
      <nav className="tabs" aria-label="Calendar views">
        {TABS.map((t) => <Link key={t.id} href={`/admin/appointments?tab=${t.id}`} aria-current={t.id === tab ? "page" : undefined}>{t.label}</Link>)}
      </nav>

      {tab === "calendar" && (
        <section className="card flush">
          <div className={css.toolbar}>
            <label className="field"><span>Doctor</span>
              <select defaultValue=""><option value="">All doctors</option>{docs.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
            </label>
            <span className="meta">Week from {days[0]?.label}, IST. Times follow branch hours, 9:30 AM to 9:00 PM.</span>
          </div>
          <div className={css.week} role="grid" aria-label="Week view, no appointments yet">
            <div className={css.corner} />
            {days.map((d) => <div key={d.key} className={css.dayHead} role="columnheader">{d.label}</div>)}
            {HOURS.map((h) => (
              <div key={h} className={css.rowWrap} role="row">
                <div className={css.hour} role="rowheader">{h}</div>
                {days.map((d) => (
                  <SoonButton key={d.key} what="appointments" className={css.slot}><span className="sr-only">Book {d.label} at {h}</span></SoonButton>
                ))}
              </div>
            ))}
          </div>
        </section>
      )}

      {tab !== "calendar" && (
        <section className="card soon-card stack">
          <h2>{tab === "checkin" ? "Check patients in as they arrive" : tab === "walkin" ? "Add a walk-in to today's queue" : "Waitlist for an earlier slot"}</h2>
          <p className="sub">
            {tab === "checkin" ? "Marks arrival, starts the wait timer and tells the doctor's room." : tab === "walkin" ? "Seats walk-ins between booked patients by chair and doctor." : "Offers freed slots to people who asked for an earlier time."}
            {" "}This comes with online booking.
          </p>
          <form className="form-grid" aria-label="Preview, not live">
            <label className="field"><span>Patient name or mobile</span><input placeholder="Search patients" /></label>
            <label className="field"><span>Doctor</span><select defaultValue=""><option value="">Any doctor</option>{docs.map((d) => <option key={d.id}>{d.name}</option>)}</select></label>
            <div className="row span-2"><SoonButton what="appointments" className="btn primary">{tab === "checkin" ? "Check in" : tab === "walkin" ? "Add walk-in" : "Add to waitlist"}</SoonButton></div>
          </form>
        </section>
      )}
    </>
  );
}
