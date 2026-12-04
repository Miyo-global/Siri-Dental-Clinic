import Link from "next/link";
import { and, asc, isNull, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { can } from "@/lib/permissions";
import { requireStaff } from "@/lib/admin/guard";
import { initials, rupees } from "@/lib/crm/format";
import { ageFromDob, genderShort } from "@/lib/crm/patient-utils";
import { Denied, Empty, PageHead, Pill } from "../../_components/ui";
import { patientScope } from "@/lib/crm/scope";
import { filterQuery, patientRows, patientWhere, type PatientFilter } from "./query";

export const metadata = { title: "Patients", robots: { index: false, follow: false } };

const PER = 25;

export default async function PatientsPage({ searchParams }: { searchParams: Promise<PatientFilter> }) {
  const s = await requireStaff();
  if (!can(s.role, "patients.view")) return <Denied what="patient records" />;
  const sp = await searchParams;
  const page = Math.max(1, Math.floor(Number(sp.page)) || 1);
  const where = and(patientWhere(sp), patientScope(s), isNull(schema.patients.mergedInto));
  const { patients, doctors } = schema;
  const [rows, [{ n }], docs, tags] = await Promise.all([
    patientRows(where, { limit: PER, offset: (page - 1) * PER, clinical: can(s.role, "patients.clinical") }),
    db().select({ n: sql<number>`count(*)::int` }).from(patients).where(where),
    db().select({ id: doctors.id, name: doctors.name }).from(doctors).orderBy(asc(doctors.name)),
    db().selectDistinct({ tag: sql<string>`jsonb_array_elements_text(${patients.tags})` }).from(patients).orderBy(sql`1`).limit(200),
  ]);
  const pages = Math.max(1, Math.ceil(n / PER));
  const qs = filterQuery(sp);
  const pageHref = (p: number) => `/admin/patients?${qs ? `${qs}&` : ""}page=${p}`;
  const exportHref = (format: string) => `/admin/patients/export?${qs ? `${qs}&` : ""}format=${format}`;

  return (
    <>
      <PageHead eyebrow="Patients" title="Patient directory" sub={`${n} patient${n === 1 ? "" : "s"}${qs ? " match these filters" : ""}`} actions={
        <>
          <a className="btn" href={exportHref("csv")} download>Export CSV</a>
          <a className="btn" href={exportHref("xlsx")} download>Export XLSX</a>
          {can(s.role, "patients.edit") && <Link className="btn primary" href="/admin/patients/new">New patient</Link>}
        </>
      } />
      <form className="filters card" role="search" aria-label="Filter patients">
        <label className="field"><span>Search</span><input name="q" type="search" defaultValue={sp.q} placeholder="Name, phone, code or email" /></label>
        <label className="field"><span>Doctor</span>
          <select name="doctor" defaultValue={sp.doctor || ""}><option value="">Any</option><option value="none">Not assigned</option>{docs.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
        </label>
        <label className="field"><span>Status</span>
          <select name="status" defaultValue={sp.status || ""}><option value="">Any</option><option value="active">Active</option><option value="inactive">Inactive</option></select>
        </label>
        <label className="field"><span>Tag</span>
          <select name="tag" defaultValue={sp.tag || ""}><option value="">Any</option>{tags.map((t) => <option key={t.tag} value={t.tag}>{t.tag}</option>)}</select>
        </label>
        <button className="btn">Apply</button>
        {qs && <Link className="btn ghost" href="/admin/patients">Clear</Link>}
      </form>
      {rows.length === 0 ? (
        <div className="card"><Empty title={qs ? "No patients match these filters" : "No patients yet"}>{qs ? <Link href="/admin/patients">Clear filters</Link> : can(s.role, "patients.edit") && <Link href="/admin/patients/new">Add the first patient</Link>}</Empty></div>
      ) : (
        <div className="table-wrap card flush">
          <table className="table">
            <thead><tr>
              <th scope="col">Patient</th><th scope="col">Phone</th><th scope="col">Doctor</th><th scope="col">Latest</th>
              <th scope="col" className="num">Open plan</th><th scope="col" className="num">Balance due</th><th scope="col">Status</th>
            </tr></thead>
            <tbody>
              {rows.map((r) => {
                const age = ageFromDob(r.dob);
                const bits = [r.code, age != null ? `${age} yrs` : null, genderShort(r.gender) || null].filter(Boolean).join(" · ");
                return (
                  <tr key={r.id}>
                    <td>
                      <div className="person">
                        <span className="avatar" aria-hidden>{initials(r.name)}</span>
                        <div><Link href={`/admin/patients/${r.id}`}>{r.name}</Link><div className="meta">{bits}</div></div>
                      </div>
                    </td>
                    <td>{r.phone ? <a href={`tel:${r.phone}`}>{r.phone}</a> : <span className="meta">None</span>}</td>
                    <td>{r.doctor ?? <span className="meta">Not assigned</span>}</td>
                    <td className="meta">{r.lastPlan ?? r.lastNote ?? "Nothing yet"}</td>
                    <td className="num">{r.openPlanPaise ? rupees(r.openPlanPaise) : <span className="meta">None</span>}</td>
                    <td className="num">{r.balancePaise > 0 ? <strong>{rupees(r.balancePaise)}</strong> : <span className="meta">None</span>}</td>
                    <td>{r.status === "active" ? <Pill tone="success" icon="●">Active</Pill> : <Pill tone="neutral" icon="○">Inactive</Pill>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {pages > 1 && (
        <nav className="pager" aria-label="Pages">
          {page > 1 ? <Link className="btn sm" href={pageHref(page - 1)}>Previous</Link> : <span />}
          <span className="meta">Page {page} of {pages}</span>
          {page < pages ? <Link className="btn sm" href={pageHref(page + 1)}>Next</Link> : <span />}
        </nav>
      )}
    </>
  );
}
