import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { can } from "@/lib/permissions";
import { requireStaff } from "@/lib/admin/guard";
import { type ClinicDetails } from "@/lib/crm/patient-utils";
import { addLeave, deleteLeave, saveBranch, saveClinic, saveDoctor } from "../../_actions/clinic";
import { istDayKey } from "@/lib/admin/ist";
import { ActionForm } from "../../_components/ActionForm";
import { Denied, PageHead, Pill } from "../../_components/ui";


type SP = { doctor?: string };

export type ClinicTab = "details" | "doctors" | "leave" | "branches";

export async function ClinicSetup({ tab, searchParams }: { tab: ClinicTab; searchParams: Promise<SP> }) {
  const s = await requireStaff();
  if (!can(s.role, "crm.settings")) return <Denied what="clinic setup" />;
  const sp = await searchParams;
  const { doctors, settings } = schema;
  const [brs, leave, docUsers] = await Promise.all([
    db().select().from(schema.branches).orderBy(asc(schema.branches.sort), asc(schema.branches.name)),
    db().select({ l: schema.doctorLeave, doctor: doctors.name }).from(schema.doctorLeave).innerJoin(doctors, eq(doctors.id, schema.doctorLeave.doctorId)).orderBy(asc(schema.doctorLeave.fromDate)),
    db().select({ id: schema.user.id, name: schema.user.name }).from(schema.user).where(eq(schema.user.role, "doctor")).orderBy(asc(schema.user.name)),
  ]);
  const today = istDayKey(new Date());
  const [docs, [clinicRow]] = await Promise.all([
    db().select().from(doctors).orderBy(asc(doctors.name)),
    db().select().from(settings).where(eq(settings.key, "clinic")),
  ]);
  const c = (clinicRow?.value ?? {}) as Partial<ClinicDetails>;
  const ed = docs.find((d) => d.id === Number(sp.doctor));

  return (
    <>
      <PageHead eyebrow="Settings" title="Clinic setup" sub="Doctors, leave, branches and the details printed on invoices. Prices live under Services." />
      <nav className="tabs" aria-label="Sections">{([["details", "", "Clinic details"], ["doctors", "/doctors", "Doctors"], ["leave", "/leave", "Leave"], ["branches", "/branches", "Branches and chairs"]] as const).map(([k, p, l]) => <Link key={k} href={`/admin/clinic${p}`} aria-current={tab === k ? "page" : undefined}>{l}</Link>)}<Link href="/admin/services">Services and prices</Link><Link href="/admin/forms">Consent forms</Link></nav>

      {tab === "doctors" && (
      <section className="card stack" aria-labelledby="doc-h" id="doctors">
        <h2 id="doc-h">Doctors</h2>
        {docs.some((d) => !d.nameConfirmed) && <p className="hint">Names marked unconfirmed are placeholders. Check the spelling with each doctor, then tick the box.</p>}
        {docs.length > 0 && (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th scope="col">Name</th><th scope="col">Specialty</th><th scope="col">Registration no.</th><th scope="col">Spelling</th><th scope="col">Website</th><th scope="col">Status</th><th scope="col"><span className="sr-only">Edit</span></th></tr></thead>
              <tbody>
                {docs.map((d) => (
                  <tr key={d.id}>
                    <td>{d.name}</td>
                    <td>{d.specialty ?? <span className="meta">None</span>}</td>
                    <td>{d.registrationNo ?? <span className="meta">None</span>}</td>
                    <td>{d.nameConfirmed ? <Pill tone="success" icon="✓">Confirmed</Pill> : <Pill tone="warning" icon="!">Unconfirmed</Pill>}</td>
                    <td>{d.public ? "Shown" : <span className="meta">Hidden</span>}</td>
                    <td>{d.active ? "Active" : <span className="meta">Inactive</span>}</td>
                    <td><Link className="btn sm" href={`/admin/clinic/doctors?doctor=${d.id}#doctor-form`}>Edit</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <ActionForm key={ed?.id ?? "new"} action={saveDoctor} success={ed ? "Doctor saved." : "Doctor added."} reset={!ed} redirectTo={ed ? "/admin/clinic/doctors" : undefined} label={ed ? "Edit doctor" : "Add doctor"}>
          <h3 id="doctor-form">{ed ? `Edit ${ed.name}` : "Add a doctor"}</h3>
          {ed && <input type="hidden" name="id" value={ed.id} />}
          <div className="form-grid">
            <label className="field"><span>Name</span><input name="name" required maxLength={120} defaultValue={ed?.name} placeholder="Dr. Full Name" /></label>
            <label className="field"><span>Specialty</span><input name="specialty" maxLength={120} defaultValue={ed?.specialty ?? ""} placeholder="Orthodontist" /></label>
            <label className="field"><span>Registration no.</span><input name="registrationNo" maxLength={60} defaultValue={ed?.registrationNo ?? ""} /></label>
            <label className="field"><span>Staff login (for &quot;my patients&quot;)</span>
              <select name="userId" defaultValue={ed?.userId ?? ""}><option value="">Not linked</option>{docUsers.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
            </label>
            <div className="stack">
              <label className="check"><input type="checkbox" name="public" defaultChecked={ed?.public ?? false} /><span>Show on the website</span></label>
              <label className="check"><input type="checkbox" name="nameConfirmed" defaultChecked={ed?.nameConfirmed ?? false} /><span>Name spelling confirmed</span></label>
              <label className="check"><input type="checkbox" name="active" defaultChecked={ed?.active ?? true} /><span>Active</span></label>
            </div>
          </div>
          <div className="row"><button className="btn primary">{ed ? "Save doctor" : "Add doctor"}</button>{ed && <Link className="btn ghost" href="/admin/clinic/doctors">Cancel</Link>}</div>
        </ActionForm>
      </section>
      )}

      {tab === "leave" && (
      <section className="card stack" aria-labelledby="lv-h" id="leave">
        <h2 id="lv-h">Doctor leave</h2>
        {leave.length === 0 ? <p className="meta">No leave recorded.</p> : (
          <ul className="list">
            {leave.map(({ l, doctor }) => (
              <li key={l.id}>
                <span><strong>{doctor}</strong>, {l.fromDate === l.toDate ? l.fromDate : `${l.fromDate} to ${l.toDate}`}{l.reason ? `, ${l.reason}` : ""}{l.toDate < today && <span className="meta"> (past)</span>}</span>
                <ActionForm action={deleteLeave} success="Leave removed." className="inline" confirm="Remove this leave?"><input type="hidden" name="id" value={l.id} /><button className="btn sm ghost danger">Remove</button></ActionForm>
              </li>
            ))}
          </ul>
        )}
        <ActionForm action={addLeave} success="Leave added." reset label="Add leave">
          <div className="form-grid">
            <label className="field"><span>Doctor</span><select name="doctorId" required defaultValue=""><option value="" disabled>Pick a doctor</option>{docs.filter((d) => d.active).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
            <label className="field"><span>Reason (optional)</span><input name="reason" maxLength={200} /></label>
            <label className="field"><span>First day</span><input type="date" name="fromDate" required min={today} /></label>
            <label className="field"><span>Last day</span><input type="date" name="toDate" required min={today} /></label>
          </div>
          <div><button className="btn primary">Add leave</button></div>
        </ActionForm>
      </section>
      )}

      {tab === "branches" && (
      <section className="card stack" aria-labelledby="br-h" id="branches">
        <h2 id="br-h">Branches</h2>
        <p className="meta">Shown on the website Locations page. Inactive branches are hidden there.</p>
        <ul className="list">
          {brs.map((b) => (
            <li key={b.id}>
              <details>
                <summary className="link"><strong>{b.name}</strong> <span className="meta">{b.state}, {b.hours}, {b.chairs} chairs{b.active ? "" : ", inactive"}</span></summary>
                <ActionForm action={saveBranch} success="Branch saved." label={`Edit ${b.name}`}>
                  <input type="hidden" name="id" value={b.id} />
                  <p className="meta">{b.address}{b.pincode ? ` ${b.pincode}` : ""}</p>
                  <div className="form-grid">
                    <label className="field"><span>Phone</span><input name="phone" maxLength={40} defaultValue={b.phone ?? ""} /></label>
                    <label className="field"><span>Hours</span><input name="hours" required maxLength={120} defaultValue={b.hours} /></label>
                    <label className="field"><span>Chairs</span><input name="chairs" type="number" min={1} max={50} required defaultValue={b.chairs} /></label>
                    <label className="check"><input type="checkbox" name="active" defaultChecked={b.active} /><span>Active</span></label>
                  </div>
                  <div><button className="btn">Save branch</button></div>
                </ActionForm>
              </details>
            </li>
          ))}
        </ul>
      </section>
      )}

      {tab === "details" && (
      <section className="card stack" aria-labelledby="cl-h" id="details">
        <h2 id="cl-h">Clinic details</h2>
        <p className="hint">Printed on invoices.</p>
        <ActionForm action={saveClinic} success="Clinic details saved." label="Clinic details">
          <div className="form-grid">
            <label className="field"><span>Clinic name</span><input name="name" required maxLength={120} defaultValue={c.name ?? "Siri Dental"} /></label>
            <label className="field"><span>Legal name</span><input name="legalName" maxLength={160} defaultValue={c.legalName ?? ""} /></label>
            <label className="field"><span>GSTIN</span><input name="gstin" maxLength={15} defaultValue={c.gstin ?? ""} placeholder="36ABCDE1234F1Z5" autoCapitalize="characters" /></label>
            <label className="field"><span>Invoice prefix</span><input name="invoicePrefix" maxLength={8} defaultValue={c.invoicePrefix ?? "SD"} aria-describedby="prefix-hint" /><small id="prefix-hint" className="hint">Invoice numbers look like SD/2026-27/0001.</small></label>
            <label className="field"><span>Phone</span><input name="phone" type="tel" maxLength={40} defaultValue={c.phone ?? ""} /></label>
            <label className="field"><span>Email</span><input name="email" type="email" defaultValue={c.email ?? ""} /></label>
            <label className="field span-2"><span>Address</span><textarea name="address" rows={2} maxLength={500} defaultValue={c.address ?? ""} /></label>
            <label className="field"><span>UPI ID for invoice QR</span><input name="upiId" maxLength={80} defaultValue={c.upiId ?? ""} placeholder="siridental@okhdfc" /></label>
            <label className="field span-2"><span>Invoice footer</span><textarea name="invoiceFooter" rows={2} maxLength={1000} defaultValue={c.invoiceFooter ?? ""} placeholder="Thank you for choosing Siri Dental." /></label>
          </div>
          <div><button className="btn primary">Save clinic details</button></div>
        </ActionForm>
      </section>
      )}
    </>
  );
}
