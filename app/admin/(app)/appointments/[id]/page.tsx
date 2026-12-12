import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireStaff, pgId } from "@/lib/admin/guard";
import { can } from "@/lib/permissions";
import { formatIst, istDayKey } from "@/lib/admin/ist";
import { appointmentScope } from "@/lib/crm/scope";
import { istParts, minutesBetween, nextStatuses, time12 } from "@/lib/crm/appointments";
import { ActionForm } from "../../../_components/ActionForm";
import { Denied, PageHead } from "../../../_components/ui";
import { moveAppointment, rescheduleAppointment, saveAppointmentNotes } from "../../../_actions/appointments";
import { bookingOptions } from "../query";
import { BookingFields } from "../BookingFields";
import { ApptPill, MoveButtons } from "../parts";
import css from "../calendar.module.css";

export const metadata = { title: "Appointment", robots: { index: false, follow: false } };

const HISTORY: Record<string, string> = {
  create: "Booked", walk_in: "Walk-in added", reschedule: "Moved to another time", notes: "Details saved", booked: "Confirmed",
  arrived: "Checked in", in_chair: "Seated", completed: "Finished", cancelled: "Cancelled", no_show: "Marked no-show",
  undo_booked: "Check-in undone", undo_arrived: "Back to waiting",
};

const longDay = new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });

export default async function AppointmentPage({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireStaff();
  if (!can(s.role, "appointments.view")) return <Denied what="appointments" />;
  const apptId = pgId((await params).id);
  if (!(apptId > 0)) notFound(); // NaN for junk or out-of-range ids
  const { appointments, branches, doctors, treatments, patients, auditLog } = schema;
  const [r] = await db().select({ a: appointments, branch: branches.name, doctor: doctors.name, treatment: treatments.name, code: patients.code })
    .from(appointments).innerJoin(branches, eq(branches.id, appointments.branchId))
    .leftJoin(doctors, eq(doctors.id, appointments.doctorId)).leftJoin(treatments, eq(treatments.id, appointments.treatmentId))
    .leftJoin(patients, eq(patients.id, appointments.patientId))
    .where(and(eq(appointments.id, apptId), appointmentScope(s)));
  if (!r) notFound();
  const { a } = r;
  const editable = can(s.role, "appointments.edit");
  const today = istDayKey(new Date());
  const { day, time } = istParts(a.startsAt);
  const minutes = Math.round((a.endsAt.getTime() - a.startsAt.getTime()) / 60000);
  const movable = editable && ["requested", "booked", "no_show"].includes(a.status);
  const [opts, history] = await Promise.all([
    bookingOptions(s),
    db().select().from(auditLog).where(and(eq(auditLog.entity, "appointment"), eq(auditLog.entityId, String(a.id)))).orderBy(desc(auditLog.createdAt)).limit(30),
  ]);
  const branchDocs = opts.doctors.filter((d) => !d.branchIds.length || d.branchIds.includes(a.branchId));

  return (
    <>
      <PageHead eyebrow={a.kind === "walk_in" ? "Walk-in" : a.source === "website" ? "Requested online" : "Appointment"} title={a.name}
        sub={<>{longDay.format(a.startsAt)}, {time12(time)}{a.kind === "booked" ? ` for ${minutes} min` : ""} · {r.branch} · {r.doctor ?? "Any doctor"}</>}
        actions={<ApptPill status={a.status} />} />

      <div className="grid-2">
        <section className="card stack" aria-labelledby="now-h">
          <h2 id="now-h">Where the visit is</h2>
          <dl className={css.facts}>
            <dt>Person</dt><dd>{a.patientId ? <Link href={`/admin/patients/${a.patientId}`}>{a.name} {r.code ? `(${r.code})` : ""}</Link> : a.leadId && can(s.role, "leads.view") ? <Link href={`/admin/leads/${a.leadId}`}>{a.name} (lead)</Link> : a.name}</dd>
            {a.phone && <><dt>Phone</dt><dd><a href={`tel:${a.phone}`}>{a.phone}</a></dd></>}
            <dt>For</dt><dd>{r.treatment ?? a.reason ?? "Not decided"}{r.treatment && a.reason ? ` · ${a.reason}` : ""}</dd>
            {a.arrivedAt && <><dt>Arrived</dt><dd>{formatIst(a.arrivedAt)}{a.status === "arrived" ? `, waiting ${minutesBetween(a.arrivedAt)} min` : ""}</dd></>}
            {a.seatedAt && <><dt>In chair</dt><dd>{formatIst(a.seatedAt)}</dd></>}
            {a.completedAt && <><dt>Finished</dt><dd>{formatIst(a.completedAt)}</dd></>}
            {a.cancelReason && <><dt>Cancelled because</dt><dd>{a.cancelReason}</dd></>}
            {a.remindedAt && <><dt>Reminder sent</dt><dd>{formatIst(a.remindedAt)}</dd></>}
          </dl>
          {editable && a.status === "arrived" && !a.doctorId && (
            <ActionForm action={moveAppointment} success="Seated." className={css.inline} label="Seat with a doctor">
              <input type="hidden" name="id" value={a.id} /><input type="hidden" name="to" value="in_chair" />
              <label className="field"><span>Doctor</span>
                <select name="doctorId" required defaultValue=""><option value="" disabled>Pick a doctor</option>{branchDocs.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
              </label>
              <button className="btn primary">Seat in chair</button>
            </ActionForm>
          )}
          {editable && a.status !== "requested" && <MoveButtons id={a.id} status={a.status} startsAt={a.startsAt} today={today} withCancel={false} undo walkIn={a.kind === "walk_in"} skip={a.status === "arrived" && !a.doctorId ? ["in_chair"] : []} />}
          {editable && a.status === "requested" && (
            <ActionForm action={moveAppointment} success="Visit confirmed." className={css.inline} label="Confirm request">
              <input type="hidden" name="id" value={a.id} /><input type="hidden" name="to" value="booked" />
              <label className="field"><span>Doctor</span>
                <select name="doctorId" defaultValue=""><option value="">Any doctor</option>{branchDocs.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
              </label>
              <button className="btn primary">Confirm</button>
            </ActionForm>
          )}
          {a.status === "completed" && a.patientId && can(s.role, "invoices.edit") && <p><Link className="btn" href={`/admin/invoices/new?patient=${a.patientId}`}>Create invoice</Link></p>}
          {a.status === "arrived" && !a.patientId && <p className="meta">The person will be registered as a patient when checked in.</p>}
        </section>

        {editable && (
          <section className="card stack" aria-labelledby="notes-h">
            <h2 id="notes-h">{a.patientId ? "Notes" : "Details and notes"}</h2>
            <ActionForm action={saveAppointmentNotes} className="form-grid one" label="Visit notes">
              <input type="hidden" name="id" value={a.id} />
              {!a.patientId && <>
                <label className="field"><span>Name</span><input name="name" required maxLength={120} defaultValue={a.name} /></label>
                <label className="field"><span>Phone</span><input name="phone" type="tel" inputMode="tel" maxLength={30} defaultValue={a.phone ?? ""} /></label>
              </>}
              <label className="field"><span>Treatment</span>
                <select name="treatmentId" defaultValue={a.treatmentId ?? ""}><option value="">Not decided</option>{opts.treatments.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
              </label>
              <label className="field"><span>Reason</span><input name="reason" maxLength={300} defaultValue={a.reason ?? ""} /></label>
              <label className="field span-2"><span>Notes for the team (not clinical notes)</span><textarea name="notes" rows={3} maxLength={2000} defaultValue={a.notes ?? ""} /></label>
              <div className="row span-2"><button className="btn">Save</button></div>
            </ActionForm>
          </section>
        )}
      </div>

      {movable && (
        <section className="card stack" id="move" aria-labelledby="move-h">
          <h2 id="move-h">{a.status === "no_show" ? "Rebook at a new time" : "Move to another time"}</h2>
          <ActionForm action={rescheduleAppointment} className="form-grid" success="Visit moved." label="Move visit">
            <input type="hidden" name="id" value={a.id} />
            <BookingFields branches={opts.branches} doctors={opts.doctors} excludeId={a.id} minDay={today}
              initial={{ branchId: a.branchId, doctorId: a.doctorId, day: day < today ? today : day, time: day < today ? undefined : time, duration: [15, 30, 45, 60, 90, 120].includes(minutes) ? minutes : 30 }} />
            <div className="row span-2"><button className="btn primary">Move visit</button></div>
          </ActionForm>
        </section>
      )}

      {editable && nextStatuses(a.status).includes("cancelled") && (
        <section className="card stack" id="cancel" aria-labelledby="cancel-h">
          <h2 id="cancel-h">Cancel this visit</h2>
          <ActionForm action={moveAppointment} className={css.inline} success="Visit cancelled." confirm="Cancel this visit? The time is freed for others." label="Cancel visit">
            <input type="hidden" name="id" value={a.id} /><input type="hidden" name="to" value="cancelled" />
            <label className="field grow"><span>Reason</span><input name="reason" required maxLength={300} placeholder="For example: patient asked to move to next week" /></label>
            <button className="btn danger">Cancel visit</button>
          </ActionForm>
        </section>
      )}

      <section className="card" aria-labelledby="hist-h">
        <h2 id="hist-h">History</h2>
        <ul className="list">
          {history.map((h) => <li key={h.id}><span className="strong">{HISTORY[h.action.replace("appointment.", "")] ?? h.action.replace("appointment.", "").replace(/_/g, " ")}</span><span className="meta">{h.userEmail || "system"} · {formatIst(h.createdAt)}</span></li>)}
          <li><span><span className="strong">Created</span> <span className="meta">{a.source === "website" ? "from the website" : "by staff"}</span></span><span className="meta">{formatIst(a.createdAt)}</span></li>
        </ul>
      </section>
      <p><Link className="btn ghost" href={`/admin/appointments?view=day&day=${day}`}>Back to {day === today ? "today" : "that day"}</Link></p>
    </>
  );
}
