import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { rupees } from "@/lib/crm/format";
import { phaseTotals } from "@/lib/crm/clinical";
import { planStatusLabel } from "@/lib/crm/patient-utils";
import { Denied } from "../../../../_components/ui";
import { Letterhead, printablePatient } from "../Letterhead";

export const metadata = { title: "Treatment estimate", robots: { index: false, follow: false } };

export default async function EstimatePage({ params }: { params: Promise<{ id: string }> }) {
  const r = await printablePatient((await params).id, "patients.view", "estimate");
  if (r.denied) return <Denied what="treatment estimates" />;
  const { pt, clinic } = r;
  const items = (await db().select({ i: schema.planItems, doctor: schema.doctors.name }).from(schema.planItems)
    .leftJoin(schema.doctors, eq(schema.doctors.id, schema.planItems.doctorId))
    .where(eq(schema.planItems.patientId, pt.id)).orderBy(asc(schema.planItems.phase), asc(schema.planItems.createdAt)))
    .filter(({ i }) => i.status !== "cancelled");
  const phases = phaseTotals(items.map((x) => x.i));
  const total = phases.reduce((a, p) => a + p.paise, 0);
  return (
    <article className="card stack">
      <Letterhead clinic={clinic} pt={pt} title="Treatment estimate" back={`/admin/patients/${pt.id}#plan-h`} />
      {items.length === 0 ? <p>No treatment planned.</p> : (
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Estimate">
          <table className="table">
            <thead><tr><th scope="col">Phase</th><th scope="col">Treatment</th><th scope="col">Tooth</th><th scope="col">Status</th><th scope="col" className="num">Amount</th></tr></thead>
            <tbody>{items.map(({ i, doctor }) => (
              <tr key={i.id}><td className="num">{i.phase}</td><td>{i.title}{doctor ? <div className="meta">{doctor}</div> : null}</td><td>{i.tooth ?? ""}</td><td>{planStatusLabel(i.status)}</td><td className="num">{rupees(i.pricePaise)}</td></tr>
            ))}</tbody>
            <tfoot>
              {phases.length > 1 && phases.map((p) => <tr key={p.phase}><td colSpan={4}>Phase {p.phase}</td><td className="num">{rupees(p.paise)}</td></tr>)}
              <tr><th scope="row" colSpan={4}>Estimated total (before GST where it applies)</th><td className="num"><strong>{rupees(total)}</strong></td></tr>
            </tfoot>
          </table>
        </div>
      )}
      <p className="meta">This is an estimate. Final charges depend on what is found during treatment. Valid for 30 days.</p>
      <div className="row between" style={{ marginTop: 40 }}><span>Patient signature: ____________________</span><span>Doctor signature: ____________________</span></div>
    </article>
  );
}
