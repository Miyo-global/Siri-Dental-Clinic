import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { formQuestions } from "@/lib/crm/clinical";
import { signForm } from "../../../../../_actions/clinical";
import { ActionForm } from "../../../../../_components/ActionForm";
import { Denied } from "../../../../../_components/ui";
import { Letterhead, printablePatient } from "../../Letterhead";
import { SignaturePad } from "./SignaturePad";

export const metadata = { title: "Sign a form", robots: { index: false, follow: false } };

export default async function SignFormPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ template?: string }> }) {
  const r = await printablePatient((await params).id, "patients.edit", "form_sign");
  if (r.denied) return <Denied what="patient forms" />;
  const tid = Number((await searchParams).template);
  if (!Number.isInteger(tid) || tid < 1 || tid > 2_147_483_647) notFound();
  const [t] = await db().select().from(schema.formTemplates).where(and(eq(schema.formTemplates.id, tid), eq(schema.formTemplates.active, true)));
  if (!t) notFound();
  const qs = formQuestions(t.body);
  return (
    <article className="card stack">
      <Letterhead clinic={r.clinic} pt={r.pt} title={t.title} back={`/admin/patients/${r.pt.id}#forms-h`} />
      <ActionForm action={signForm} success="Form signed and saved." redirectTo={`/admin/patients/${r.pt.id}#forms-h`} label={t.title}>
        <input type="hidden" name="patientId" value={r.pt.id} />
        <input type="hidden" name="templateId" value={t.id} />
        <div style={{ whiteSpace: "pre-wrap" }}>{t.body.split("\n").filter((l) => !l.trim().endsWith("?")).join("\n")}</div>
        {qs.map((q, i) => <label key={i} className="field"><span>{q}</span><input name={`q${i}`} maxLength={500} /></label>)}
        <label className="check"><input type="checkbox" name="agree" /><span>The patient (or guardian) has read this form and agrees.</span></label>
        <label className="field"><span>Name of the person signing</span><input name="signedName" required maxLength={120} defaultValue={r.pt.name} /></label>
        <SignaturePad />
        <div><button className="btn primary">Save signed form</button></div>
      </ActionForm>
    </article>
  );
}
