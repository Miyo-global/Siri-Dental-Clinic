import Link from "next/link";
import { and, desc, eq, ilike, isNull, or } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireStaff } from "@/lib/admin/guard";
import { can } from "@/lib/permissions";
import { istDayKey } from "@/lib/admin/ist";
import { patientScope, canSeePatient } from "@/lib/crm/scope";
import { isDay, isTime } from "@/lib/crm/appointments";
import { ActionForm } from "../../../_components/ActionForm";
import { Denied, PageHead } from "../../../_components/ui";
import { addToWaitlist, addWalkIn, createAppointment } from "../../../_actions/appointments";
import { bookingOptions } from "../query";
import { BookingFields } from "../BookingFields";

export const metadata = { title: "New appointment", robots: { index: false, follow: false } };

type SP = { mode?: string; patient?: string; lead?: string; waitlist?: string; pq?: string; day?: string; time?: string; branch?: string; doctor?: string };
const MODES = { book: "Book a visit", walkin: "Add a walk-in", waitlist: "Add to the waitlist" } as const;

export default async function NewAppointment({ searchParams }: { searchParams: Promise<SP> }) {
  const s = await requireStaff();
  if (!can(s.role, "appointments.edit")) return <Denied what="booking" />;
  const sp = await searchParams;
  const { patients, leads, waitlist } = schema;
  const mode = (sp.mode && sp.mode in MODES ? sp.mode : "book") as keyof typeof MODES;
  if (mode === "waitlist" && !can(s.role, "patients.all")) return <Denied what="the waitlist" />;
  const today = istDayKey(new Date());
  const opts = await bookingOptions(s);

  // Prefill from a waitlist entry, a lead, or a chosen patient.
  const [w] = Number(sp.waitlist) > 0 && can(s.role, "patients.all") ? await db().select().from(waitlist).where(and(eq(waitlist.id, Number(sp.waitlist)), eq(waitlist.status, "waiting"))) : [];
  const leadId = w?.leadId ?? (Number(sp.lead) > 0 && can(s.role, "leads.view") ? Number(sp.lead) : null);
  const [lead] = leadId ? await db().select({ id: leads.id, name: leads.name, phone: leads.phone, patientId: leads.patientId, branchId: leads.branchId, service: leads.service }).from(leads).where(eq(leads.id, leadId)) : [];
  const wantPatient = w?.patientId ?? (Number(sp.patient) > 0 ? Number(sp.patient) : lead?.patientId ?? null);
  const [patient] = wantPatient && (await canSeePatient(s, wantPatient))
    ? await db().select({ id: patients.id, name: patients.name, code: patients.code, phone: patients.phone, branchId: patients.branchId, doctorId: patients.doctorId }).from(patients).where(eq(patients.id, wantPatient))
    : [];

  const q = sp.pq?.trim().replace(/[%_\\]/g, "");
  const digits = q?.replace(/\D/g, "") ?? "";
  const found = q && !patient
    ? await db().select({ id: patients.id, name: patients.name, code: patients.code, phone: patients.phone }).from(patients)
      .where(and(patientScope(s), isNull(patients.mergedInto), or(ilike(patients.code, `%${q}%`), ilike(patients.name, `%${q}%`), ...(digits.length >= 4 ? [ilike(patients.phone, `%${digits}%`)] : []))))
      .orderBy(desc(patients.updatedAt)).limit(12)
    : [];
  const keep = (over: Partial<SP>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...sp, ...over })) if (v) p.set(k, String(v));
    return `/admin/appointments/new?${p}`;
  };

  const branchId = w?.branchId ?? (Number(sp.branch) || patient?.branchId || lead?.branchId || null);
  const doctorId = w?.doctorId ?? (Number(sp.doctor) || patient?.doctorId || null);
  const person = patient ? { name: patient.name, sub: `${patient.code}${patient.phone ? ` · ${patient.phone}` : ""}` } : lead ? { name: lead.name, sub: `Lead${lead.phone ? ` · ${lead.phone}` : ""}${lead.service ? ` · ${lead.service}` : ""}` } : null;
  const action = mode === "walkin" ? addWalkIn : mode === "waitlist" ? addToWaitlist : createAppointment;

  return (
    <>
      <PageHead eyebrow="Appointments" title={MODES[mode]} sub={mode === "walkin" ? "The person is here now. They go straight into today's waiting list." : mode === "waitlist" ? "For someone who wants an earlier or specific slot. Book them from the waitlist when one opens." : "Pick the person, then a free time."}
        actions={<nav className="row" aria-label="Kind">{(Object.keys(MODES) as (keyof typeof MODES)[]).filter((m) => m !== "waitlist" || can(s.role, "patients.all")).map((m) => (
          <Link key={m} className={`btn sm${m === mode ? " primary" : " ghost"}`} aria-current={m === mode ? "page" : undefined} href={keep({ mode: m })}>{m === "book" ? "Book" : m === "walkin" ? "Walk-in" : "Waitlist"}</Link>
        ))}</nav>} />

      <section className="card stack" aria-labelledby="who-h">
        <h2 id="who-h">Who is it for?</h2>
        {person ? (
          <p className="row between"><span><strong>{person.name}</strong> <span className="meta">{person.sub}</span></span>
            {!w && <Link className="btn sm ghost" href={keep({ patient: undefined, lead: undefined, pq: undefined })}>Change</Link>}</p>
        ) : (
          <>
            <form className="filters" role="search" aria-label="Find a patient">
              {Object.entries(sp).filter(([k, v]) => v && k !== "pq").map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
              <label className="field grow"><span>Find a patient by name, code or phone</span><input name="pq" type="search" defaultValue={sp.pq} placeholder="SD-00012 or 98480..." autoFocus /></label>
              <button className="btn">Search</button>
            </form>
            {q && (found.length ? (
              <ul className="list" aria-label="Matching patients">
                {found.map((p) => <li key={p.id}><Link href={keep({ patient: String(p.id), pq: undefined })} className="strong">{p.name}</Link><span className="meta">{p.code}{p.phone ? ` · ${p.phone}` : ""}</span></li>)}
              </ul>
            ) : <p className="hint" role="status">No patient matches. Enter a new caller below; they are saved as a lead and become a patient when they arrive.</p>)}
          </>
        )}
      </section>

      <ActionForm action={action} className="card form-grid" label={MODES[mode]}
        success={mode === "walkin" ? "Added to the waiting list." : mode === "waitlist" ? "Added to the waitlist." : "Visit booked."}
        redirectTo={mode === "waitlist" ? "/admin/appointments?view=waitlist" : mode === "walkin" ? "/admin/appointments?view=today" : "/admin/appointments/{id}"}>
        {patient && <input type="hidden" name="patientId" value={patient.id} />}
        {lead && !patient && <input type="hidden" name="leadId" value={lead.id} />}
        {lead && patient && mode === "book" && <input type="hidden" name="leadId" value={lead.id} />}
        {w && <input type="hidden" name="waitlistId" value={w.id} />}
        {!person && <>
          <label className="field"><span>New caller&apos;s name</span><input name="name" maxLength={120} autoComplete="off" /></label>
          <label className="field"><span>Phone</span><input name="phone" type="tel" inputMode="tel" maxLength={30} placeholder="98765 43210" /></label>
        </>}

        {mode === "book" && (
          <BookingFields branches={opts.branches} doctors={opts.doctors} minDay={today}
            initial={{ branchId, doctorId, day: sp.day && isDay(sp.day) ? sp.day : (w?.earliest && w.earliest > today ? w.earliest : today), time: sp.time && isTime(sp.time) ? sp.time : undefined }} />
        )}
        {mode === "walkin" && <>
          <label className="field"><span>Branch</span>
            <select name="branchId" required defaultValue={branchId ?? (opts.branches.length === 1 ? opts.branches[0]!.id : "")}>
              <option value="" disabled>Pick a branch</option>{opts.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </label>
          <label className="field"><span>Doctor</span>
            <select name="doctorId" defaultValue={doctorId ?? ""}>{opts.doctors.length !== 1 && <option value="">Next free doctor</option>}{opts.doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
          </label>
        </>}
        {mode === "waitlist" && <>
          <label className="field"><span>Branch</span>
            <select name="branchId" defaultValue={branchId ?? ""}><option value="">Any branch</option>{opts.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
          </label>
          <label className="field"><span>Doctor</span>
            <select name="doctorId" defaultValue={doctorId ?? ""}><option value="">Any doctor</option>{opts.doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
          </label>
          <label className="field"><span>From date</span><input type="date" name="earliest" min={today} /></label>
          <label className="field"><span>Until date</span><input type="date" name="latest" min={today} /></label>
          <label className="field"><span>Time of day</span>
            <select name="preferred" defaultValue="any"><option value="any">Any time</option><option value="morning">Morning</option><option value="afternoon">Afternoon</option><option value="evening">Evening</option></select>
          </label>
        </>}

        <label className="field"><span>Treatment</span>
          <select name="treatmentId" defaultValue=""><option value="">Not decided</option>{opts.treatments.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
        </label>
        {mode === "waitlist"
          ? <label className="field span-2"><span>Note</span><input name="note" maxLength={500} defaultValue={lead?.service ?? ""} /></label>
          : <label className="field span-2"><span>Reason for visit</span><input name="reason" maxLength={300} defaultValue={w?.note ?? lead?.service ?? ""} placeholder="For example: tooth pain, lower left" /></label>}
        {mode === "book" && <label className="field span-2"><span>Notes for the team</span><textarea name="notes" rows={2} maxLength={2000} /></label>}
        <div className="row span-2">
          <button className="btn primary">{mode === "walkin" ? "Add walk-in" : mode === "waitlist" ? "Add to waitlist" : "Book visit"}</button>
          <Link className="btn ghost" href="/admin/appointments">Back</Link>
        </div>
      </ActionForm>
    </>
  );
}
