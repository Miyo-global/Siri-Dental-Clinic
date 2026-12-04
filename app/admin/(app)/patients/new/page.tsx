import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { can } from "@/lib/permissions";
import { requireStaff } from "@/lib/admin/guard";
import { createPatient } from "../../../_actions/patients";
import { Denied, PageHead } from "../../../_components/ui";
import { PatientForm } from "../PatientForm";

export const metadata = { title: "New patient", robots: { index: false, follow: false } };

export default async function NewPatientPage() {
  const s = await requireStaff();
  if (!can(s.role, "patients.edit")) return <Denied what="patient records" />;
  const docs = await db().select({ id: schema.doctors.id, name: schema.doctors.name }).from(schema.doctors)
    .where(eq(schema.doctors.active, true)).orderBy(asc(schema.doctors.name));
  return (
    <>
      <PageHead eyebrow="Patients" title="New patient" sub="Only the name is required. Add the rest when you have it." />
      <PatientForm action={createPatient} doctors={docs} />
    </>
  );
}
