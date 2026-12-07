import Link from "next/link";
import { asc } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { can } from "@/lib/permissions";
import { requireStaff } from "@/lib/admin/guard";
import { rupees } from "@/lib/crm/format";
import { DENTAL_SAC } from "@/lib/crm/invoice";
import { GST_RATES, TREATMENT_CATEGORIES } from "@/lib/crm/patient-utils";
import { saveTreatment } from "../../_actions/clinic";
import { ActionForm } from "../../_components/ActionForm";
import { Denied, Empty, PageHead } from "../../_components/ui";

export const metadata = { title: "Services", robots: { index: false, follow: false } };

const hours = (min: number) => (min % 60 ? `${(min / 60).toFixed(1).replace(/\.0$/, "")} h` : `${min / 60} h`);

export default async function ServicesPage({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
  const s = await requireStaff();
  if (!can(s.role, "crm.settings") && !can(s.role, "invoices.view")) return <Denied what="the services list" />;
  const edit = can(s.role, "crm.settings");
  const sp = await searchParams;
  const t = schema.treatments;
  const cat = await db().select().from(t).orderBy(asc(t.category), asc(t.sort), asc(t.name));
  const et = edit ? cat.find((x) => x.id === Number(sp.edit)) : undefined;

  return (
    <>
      <PageHead eyebrow="Settings" title="Services and prices" sub="Each service sets the default price, GST rate, HSN/SAC code and chair time when it is added to an invoice or plan." />

      <section className="card stack" aria-labelledby="sv-h">
        <h2 id="sv-h">Service list</h2>
        {cat.length === 0 ? (
          <Empty title="No services yet">{edit ? "Add the first one below." : "Ask a manager to add services."}</Empty>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th scope="col">Service</th><th scope="col">Code</th><th scope="col">Category</th><th scope="col" className="num">Price</th><th scope="col" className="num">GST</th><th scope="col">HSN/SAC</th><th scope="col" className="num">Time</th><th scope="col">Status</th>{edit && <th scope="col"><span className="sr-only">Edit</span></th>}</tr></thead>
              <tbody>
                {cat.map((x) => (
                  <tr key={x.id}>
                    <td>{x.name}</td>
                    <td className="mono">{x.code ?? <span className="meta" aria-label="No code">-</span>}</td>
                    <td>{x.category}</td>
                    <td className="num">{rupees(x.pricePaise)}</td>
                    <td className="num">{x.gstRate}%</td>
                    <td className="mono">{x.hsnSac}</td>
                    <td className="num">{hours(x.durationMin)}</td>
                    <td>{x.active ? "Active" : <span className="meta">Hidden</span>}</td>
                    {edit && <td><Link className="btn sm" href={`/admin/services?edit=${x.id}#service-form`}>Edit</Link></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {edit && (
        <section className="card stack" aria-labelledby="service-form">
          <ActionForm key={et?.id ?? "new"} action={saveTreatment} success={et ? "Service saved." : "Service added."} reset={!et} redirectTo={et ? "/admin/services" : undefined} label={et ? "Edit service" : "Add service"}>
            <h2 id="service-form">{et ? `Edit ${et.name}` : "Add a service"}</h2>
            {et && <input type="hidden" name="id" value={et.id} />}
            <div className="form-grid">
              <label className="field"><span>Name</span><input name="name" required maxLength={120} defaultValue={et?.name} /></label>
              <label className="field"><span>Code (optional)</span><input name="code" maxLength={20} defaultValue={et?.code ?? ""} placeholder="RCT-1" /></label>
              <label className="field"><span>Category</span>
                <select name="category" required defaultValue={et?.category ?? "General"}>{TREATMENT_CATEGORIES.map((x) => <option key={x}>{x}</option>)}</select>
              </label>
              <label className="field"><span>Price (₹)</span><input name="price" required inputMode="decimal" defaultValue={et ? (et.pricePaise / 100).toFixed(2) : ""} placeholder="0.00" /></label>
              <label className="field"><span>GST rate</span>
                <select name="gstRate" defaultValue={et?.gstRate ?? 0}>{GST_RATES.map((r) => <option key={r} value={r}>{r}%</option>)}</select>
              </label>
              <label className="field"><span>HSN/SAC</span><input name="hsnSac" required inputMode="numeric" maxLength={8} defaultValue={et?.hsnSac ?? DENTAL_SAC} /></label>
              <label className="field"><span>Chair time (minutes)</span><input name="durationMin" type="number" min={5} max={600} step={5} defaultValue={et?.durationMin ?? 30} /></label>
              <label className="field"><span>Sort order</span><input name="sort" type="number" min={0} max={9999} defaultValue={et?.sort ?? 0} /></label>
              <label className="check"><input type="checkbox" name="active" defaultChecked={et?.active ?? true} /><span>Active (shown when adding to plans and invoices)</span></label>
            </div>
            <div className="row"><button className="btn primary">{et ? "Save service" : "Add service"}</button>{et && <Link className="btn ghost" href="/admin/services">Cancel</Link>}</div>
          </ActionForm>
        </section>
      )}
    </>
  );
}
