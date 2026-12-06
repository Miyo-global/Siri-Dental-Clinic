import { db, schema } from "@/lib/db";
import { can, usesBlog } from "@/lib/permissions";
import { requireStaff } from "@/lib/admin/guard";
import { deleteAuthor, saveAuthor } from "../../_actions/content";
import { ActionForm } from "../../_components/ActionForm";
import { Denied, Empty, PageHead, Pill } from "../../_components/ui";

export const metadata = { title: "Authors", robots: { index: false, follow: false } };
type A = typeof schema.authors.$inferSelect;

function Fields({ a }: { a?: A }) {
  return (
    <div className="form-grid">
      {a && <input type="hidden" name="id" value={a.id} />}
      <label className="field"><span>Name</span><input name="name" defaultValue={a?.name} required placeholder="Dr. Full Name" /></label>
      <label className="field"><span>Slug</span><input name="slug" defaultValue={a?.slug} placeholder="From name" /></label>
      <label className="field"><span>Credentials</span><input name="credentials" defaultValue={a?.credentials || ""} placeholder="BDS, MDS" /></label>
      <label className="field"><span>Speciality</span><input name="speciality" defaultValue={a?.speciality || ""} /></label>
      <label className="field"><span>Registration number</span><input name="registrationNo" defaultValue={a?.registrationNo || ""} /></label>
      <label className="field"><span>Years of practice</span><input name="years" type="number" min={0} max={80} defaultValue={a?.years ?? ""} /></label>
      <label className="field span-2"><span>Photo URL</span><input name="photo" defaultValue={a?.photo || ""} placeholder="https://" /></label>
      <label className="field span-2"><span>Bio</span><textarea name="bio" rows={4} defaultValue={a?.bio || ""} /></label>
      <label className="field"><span>Social links, one per line as name: https://...</span><textarea name="socials" rows={3} defaultValue={Object.entries(a?.socials || {}).map(([k, v]) => `${k}: ${v}`).join("\n")} /></label>
      <label className="field"><span>Same-as profiles, one https link per line</span><textarea name="sameAs" rows={3} defaultValue={(a?.sameAs || []).join("\n")} /></label>
    </div>
  );
}

export default async function Authors() {
  const s = await requireStaff();
  if (!usesBlog(s.role)) return <Denied what="the blog studio" />;
  const manage = can(s.role, "authors.manage");
  const rows = await db().select().from(schema.authors).orderBy(schema.authors.name);
  return (
    <>
      <PageHead eyebrow="People" title="Authors and clinicians" sub="Dentist profiles shown as authors and medical reviewers." />
      {!rows.length && <div className="card"><Empty title="No profiles yet">Add the dentists who write or review posts.</Empty></div>}
      <div className="stack">
        {rows.map((a) => (
          <details key={a.id} className="card">
            <summary>
              <strong>{a.name}</strong> <span className="meta">{[a.credentials, a.speciality].filter(Boolean).join(" · ")}</span>
              {a.isSample && <Pill tone="warning" icon="!">Sample profile</Pill>}
            </summary>
            {manage ? (
              <>
                <ActionForm action={saveAuthor} success="Profile saved."><Fields a={a} /><button className="btn">Save profile</button></ActionForm>
                <ActionForm action={deleteAuthor} success="Profile deleted." confirm={`Delete ${a.name}?`}><input type="hidden" name="id" value={a.id} /><button className="btn sm danger">Delete</button></ActionForm>
              </>
            ) : <p className="sub">{a.bio}</p>}
          </details>
        ))}
      </div>
      {manage && (
        <section className="card">
          <h2>New profile</h2>
          <ActionForm action={saveAuthor} success="Profile created." reset><Fields /><button className="btn primary">Create profile</button></ActionForm>
        </section>
      )}
    </>
  );
}
