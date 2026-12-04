import { asc, eq, or } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db, schema } from "@/lib/db";
import { can } from "@/lib/permissions";
import { requireStaff } from "@/lib/admin/guard";
import { canSeePatient } from "@/lib/crm/scope";

import { setPatientStatus, updatePatient } from "../../../../_actions/patients";
import { ActionForm } from "../../../../_components/ActionForm";
import { Denied, PageHead } from "../../../../_components/ui";
import { PatientForm } from "../../PatientForm";

export const metadata = { title: "Edit patient", robots: { index: false, follow: false } };

export default async function EditPatientPage({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireStaff();
  if (!can(s.role, "patients.edit")) return <Denied what="patient records" />;
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1) notFound();
  const { patients, doctors } = schema;
  if (!(await canSeePatient(s, id))) return <Denied what="this patient" />;
  const [p] = await db().select().from(patients).where(eq(patients.id, id));
  if (!p) notFound();
  const docs = await db().select({ id: doctors.id, name: doctors.name }).from(doctors)
    .where(p.doctorId ? or(eq(doctors.active, true), eq(doctors.id, p.doctorId)) : eq(doctors.active, true)).orderBy(asc(doctors.name));
  const inactive = p.status === "inactive";
  return (
    <>
      <PageHead eyebrow={`Patients / ${p.code}`} title={`Edit ${p.name}`} actions={
        <ActionForm action={setPatientStatus} className="inline" success={inactive ? "Patient marked active." : "Patient marked inactive."}
          confirm={inactive ? undefined : "Mark this patient inactive? They stay in the records and can be reactivated."}>
          <input type="hidden" name="id" value={p.id} />
          <input type="hidden" name="status" value={inactive ? "active" : "inactive"} />
          <button className={inactive ? "btn" : "btn danger"}>{inactive ? "Mark active" : "Mark inactive"}</button>
        </ActionForm>
      } />
      <PatientForm action={updatePatient} doctors={docs} initial={p} />
    </>
  );
}
