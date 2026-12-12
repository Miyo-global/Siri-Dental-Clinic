import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { Denied } from "../../../../../_components/ui";
import { Letterhead, printablePatient } from "../../Letterhead";

export const metadata = { title: "Prescription", robots: { index: false, follow: false } };

export default async function RxPage({ params }: { params: Promise<{ id: string; rid: string }> }) {
  const p = await params;
  const r = await printablePatient(p.id, "patients.clinical", "prescription");
  if (r.denied) return <Denied what="prescriptions" />;
  const rid = Number(p.rid);
  if (!Number.isInteger(rid) || rid < 1 || rid > 2_147_483_647) notFound();
  const [rx] = await db().select({ r: schema.prescriptions, doctor: schema.doctors }).from(schema.prescriptions)
    .leftJoin(schema.doctors, eq(schema.doctors.id, schema.prescriptions.doctorId))
    .where(and(eq(schema.prescriptions.id, rid), eq(schema.prescriptions.patientId, r.pt.id)));
  if (!rx) notFound();
  return (
    <article className="card stack">
      <Letterhead clinic={r.clinic} pt={r.pt} title="Prescription" date={rx.r.createdAt} back={`/admin/patients/${r.pt.id}#rx-h`} />
      <h2 aria-label="Prescription">℞</h2>
      <ol className="stack">
        {rx.r.items.map((i, k) => (
          <li key={k}><strong>{i.drug}</strong>{i.dose ? `, ${i.dose}` : ""}{i.freq ? `, ${i.freq}` : ""}{i.days ? `, for ${i.days} ${i.days === 1 ? "day" : "days"}` : ""}{i.note ? <div className="meta">{i.note}</div> : null}</li>
        ))}
      </ol>
      {rx.r.advice && <p><strong>Advice:</strong> {rx.r.advice}</p>}
      <div style={{ marginTop: 40, textAlign: "right" }}>
        <p>____________________</p>
        <p><strong>{rx.doctor?.name ?? "Doctor"}</strong>{rx.doctor?.registrationNo ? <span className="meta"> Reg. no. {rx.doctor.registrationNo}</span> : null}</p>
      </div>
    </article>
  );
}
