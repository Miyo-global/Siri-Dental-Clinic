import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { can } from "@/lib/permissions";
import { requireStaff } from "@/lib/admin/guard";
import { rupees } from "@/lib/crm/format";
import { GST_RATES, TREATMENT_CATEGORIES, type ClinicDetails } from "@/lib/crm/patient-utils";
import { addLeave, deleteLeave, saveBranch, saveClinic, saveDoctor, saveTreatment } from "../../_actions/clinic";
import { istDayKey } from "@/lib/admin/ist";
import { ActionForm } from "../../_components/ActionForm";
import { Denied, PageHead, Pill } from "../../_components/ui";

export const metadata = { title: "Clinic setup", robots: { index: false, follow: false } };

type SP = { doctor?: string; treatment?: string };

export default async function ClinicPage({ searchParams }: { searchParams: Promise<SP> }) {
  const s = await requireStaff();
  if (!can(s.role, "crm.settings")) return <Denied what="clinic setup" />;
  const sp = await searchParams;
  const { doctors, treatments, settings } = schema;
  const [brs, leave, docUsers] = await Promise.all([
    db().select().from(schema.branches).orderBy(asc(schema.branches.sort), asc(schema.branches.name)),
    db().select({ l: schema.doctorLeave, doctor: doctors.name }).from(schema.doctorLeave).innerJoin(doctors, eq(doctors.id, schema.doctorLeave.doctorId)).orderBy(asc(schema.doctorLeave.fromDate)),
    db().select({ id: schema.user.id, name: schema.user.name }).from(schema.user).where(eq(schema.user.role, "doctor")).orderBy(asc(schema.user.name)),
  ]);
  const today = istDayKey(new Date());
  const [docs, cat, [clinicRow]] = await Promise.all([
    db().select().from(doctors).orderBy(asc(doctors.name)),
    db().select().from(treatments).orderBy(asc(treatments.category), asc(treatments.sort), asc(treatments.name)),
    db().select().from(settings).where(eq(settings.key, "clinic")),
  ]);
  const c = (clinicRow?.value ?? {}) as Partial<ClinicDetails>;
  const ed = docs.find((d) => d.id === Number(sp.doctor));
  const et = cat.find((t) => t.id === Number(sp.treatment));

  return (
    <>
      <PageHead eyebrow="Settings" title="Clinic setup" sub="Doctors, leave, branches, the treatment price list and the details printed on invoices." />
      <nav className="tabs" aria-label="Sections"><a href="#doctors">Doctors</a><a href="#leave">Leave</a><a href="#branches">Branches</a><a href="#treatments">Prices</a><a href="#details">Invoice details</a></nav>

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
                    <td><Link className="btn sm" href={`/admin/clinic?doctor=${d.id}#doctor-form`}>Edit</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <ActionForm key={ed?.id ?? "new"} action={saveDoctor} success={ed ? "Doctor saved." : "Doctor added."} reset={!ed} redirectTo={ed ? "/admin/clinic#doctors" : undefined} label={ed ? "Edit doctor" : "Add doctor"}>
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
          <div className="row"><button className="btn primary">{ed ? "Save doctor" : "Add doctor"}</button>{ed && <Link className="btn ghost" href="/admin/clinic#doctors">Cancel</Link>}</div>
        </ActionForm>
      </section>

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

      <section className="card stack" aria-labelledby="br-h" id="branches">
        <h2 id="br-h">Branches</h2>
        <p className="meta">Shown on the website Locations page. Inactive branches are hidden there.</p>
        <ul className="list">
          {brs.map((b) => (
            <li key={b.id}>
              <details>
                <summary className="link"><strong>{b.name}</strong> <span className="meta">{b.state}, {b.hours}{b.active ? "" : ", inactive"}</span></summary>
                <ActionForm action={saveBranch} success="Branch saved." label={`Edit ${b.name}`}>
                  <input type="hidden" name="id" value={b.id} />
                  <p className="meta">{b.address}{b.pincode ? ` ${b.pincode}` : ""}</p>
                  <div className="form-grid">
                    <label className="field"><span>Phone</span><input name="phone" maxLength={40} defaultValue={b.phone ?? ""} /></label>
                    <label className="field"><span>Hours</span><input name="hours" required maxLength={120} defaultValue={b.hours} /></label>
                    <label className="check"><input type="checkbox" name="active" defaultChecked={b.active} /><span>Active</span></label>
                  </div>
                  <div><button className="btn">Save branch</button></div>
                </ActionForm>
              </details>
            </li>
          ))}
        </ul>
      </section>

      <section className="card stack" aria-labelledby="tr-h" id="treatments">
        <h2 id="tr-h">Treatment catalogue</h2>
        <p className="hint">Prices are the default when a treatment is added to a plan or invoice. Staff can change them per patient.</p>
        {cat.length > 0 && (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th scope="col">Treatment</th><th scope="col">Category</th><th scope="col" className="num">Price</th><th scope="col" className="num">GST</th><th scope="col" className="num">Sort</th><th scope="col">Status</th><th scope="col"><span className="sr-only">Edit</span></th></tr></thead>
              <tbody>
                {cat.map((t) => (
                  <tr key={t.id}>
                    <td>{t.name}</td>
                    <td>{t.category}</td>
                    <td className="num">{rupees(t.pricePaise)}</td>
                    <td className="num">{t.gstRate}%</td>
                    <td className="num">{t.sort}</td>
                    <td>{t.active ? "Active" : <span className="meta">Hidden</span>}</td>
                    <td><Link className="btn sm" href={`/admin/clinic?treatment=${t.id}#treatment-form`}>Edit</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <ActionForm key={et?.id ?? "new"} action={saveTreatment} success={et ? "Treatment saved." : "Treatment added."} reset={!et} redirectTo={et ? "/admin/clinic#treatments" : undefined} label={et ? "Edit treatment" : "Add treatment"}>
          <h3 id="treatment-form">{et ? `Edit ${et.name}` : "Add a treatment"}</h3>
          {et && <input type="hidden" name="id" value={et.id} />}
          <div className="form-grid">
            <label className="field"><span>Name</span><input name="name" required maxLength={120} defaultValue={et?.name} /></label>
            <label className="field"><span>Category</span>
              <select name="category" required defaultValue={et?.category ?? "General"}>{TREATMENT_CATEGORIES.map((x) => <option key={x}>{x}</option>)}</select>
            </label>
            <label className="field"><span>Price (₹)</span><input name="price" required inputMode="decimal" defaultValue={et ? (et.pricePaise / 100).toFixed(2) : ""} placeholder="0.00" /></label>
            <label className="field"><span>GST rate</span>
              <select name="gstRate" defaultValue={et?.gstRate ?? 0}>{GST_RATES.map((r) => <option key={r} value={r}>{r}%</option>)}</select>
            </label>
            <label className="field"><span>Sort order</span><input name="sort" type="number" min={0} max={9999} defaultValue={et?.sort ?? 0} /></label>
            <label className="check"><input type="checkbox" name="active" defaultChecked={et?.active ?? true} /><span>Active (shown when adding to plans and invoices)</span></label>
          </div>
          <div className="row"><button className="btn primary">{et ? "Save treatment" : "Add treatment"}</button>{et && <Link className="btn ghost" href="/admin/clinic#treatments">Cancel</Link>}</div>
        </ActionForm>
      </section>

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
    </>
  );
}
