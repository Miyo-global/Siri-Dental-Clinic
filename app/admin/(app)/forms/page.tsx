import Link from "next/link";
import { asc } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { can } from "@/lib/permissions";
import { requireStaff } from "@/lib/admin/guard";
import { FORM_KINDS } from "@/lib/crm/clinical";
import { saveFormTemplate } from "../../_actions/clinical";
import { ActionForm } from "../../_components/ActionForm";
import { Denied, Empty, PageHead } from "../../_components/ui";

export const metadata = { title: "Consent and intake forms", robots: { index: false, follow: false } };

export default async function FormTemplatesPage({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
  const s = await requireStaff();
  const sp = await searchParams;
  if (!can(s.role, "crm.settings")) return <Denied what="form templates" />;
  const rows = await db().select().from(schema.formTemplates).orderBy(asc(schema.formTemplates.title));
  const et = rows.find((r) => r.id === Number(sp.edit));
  return (
    <>
      <PageHead eyebrow="Settings" title="Consent and intake forms" sub="Patients sign these on a tablet from their record. Lines ending in a question mark become answer boxes." />
      <section className="card stack" aria-label="Form templates">
        {rows.length === 0 ? <Empty title="No forms yet">Add your first consent form below.</Empty> : (
          <ul className="list">{rows.map((r) => <li key={r.id}><span><strong>{r.title}</strong> <span className="meta">{FORM_KINDS.find((k) => k.id === r.kind)?.label}{r.active ? "" : ", hidden"}</span></span><Link className="btn sm" href={`/admin/forms?edit=${r.id}#form-edit`}>Edit</Link></li>)}</ul>
        )}
      </section>
      <section className="card stack" aria-labelledby="form-edit">
        <h2 id="form-edit">{et ? `Edit ${et.title}` : "Add a form"}</h2>
        <ActionForm key={et?.id ?? "new"} action={saveFormTemplate} success="Form saved." reset={!et} redirectTo={et ? "/admin/forms" : undefined} label="Form template">
          {et && <input type="hidden" name="id" value={et.id} />}
          <div className="form-grid">
            <label className="field"><span>Title</span><input name="title" required maxLength={120} defaultValue={et?.title} placeholder="Consent for root canal treatment" /></label>
            <label className="field"><span>Kind</span><select name="kind" defaultValue={et?.kind ?? "consent"}>{FORM_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}</select></label>
            <label className="field span-2"><span>Text</span><textarea name="body" required rows={10} maxLength={10000} defaultValue={et?.body} /></label>
            <label className="check"><input type="checkbox" name="active" defaultChecked={et?.active ?? true} /><span>Available to sign</span></label>
          </div>
          <div><button className="btn primary">Save form</button></div>
        </ActionForm>
      </section>
    </>
  );
}
