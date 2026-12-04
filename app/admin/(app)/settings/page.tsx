import { asc, like, not, and } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { can } from "@/lib/permissions";
import { requireStaff } from "@/lib/admin/guard";
import { deleteSetting, saveSetting } from "../../_actions/admin";
import { ActionForm } from "../../_components/ActionForm";
import { Denied, PageHead } from "../../_components/ui";

export const metadata = { title: "Settings", robots: { index: false, follow: false } };

export default async function Settings() {
  const s = await requireStaff();
  if (!can(s.role, "settings.manage")) return <Denied what="settings" />;
  const { settings } = schema;
  const site = await db().select().from(settings).where(and(not(like(settings.key, "invite:%")), not(like(settings.key, "views:%")))).orderBy(asc(settings.key));
  return (
    <>
      <PageHead eyebrow="Admin" title="Settings" sub={<>Site values. Staff, roles and invites live in <a href="/admin/staff">Staff and roles</a>.</>} />

      <section className="card">
        <h2>Site settings</h2>
        <p className="sub">Simple key and value pairs. Values that look like JSON are stored as JSON.</p>
        <div className="stack">
          {site.map((row) => (
            <div key={row.key} className="row-form">
              <ActionForm action={saveSetting} success="Setting saved." className="inline grow">
                <input type="hidden" name="key" value={row.key} />
                <code>{row.key}</code>
                <label className="sr-only" htmlFor={`set-${row.key}`}>Value</label>
                <input id={`set-${row.key}`} name="value" defaultValue={typeof row.value === "string" ? row.value : JSON.stringify(row.value)} className="grow" />
                <button className="btn sm">Save</button>
              </ActionForm>
              <ActionForm action={deleteSetting} success="Setting removed." confirm={`Remove ${row.key}?`} className="inline">
                <input type="hidden" name="key" value={row.key} /><button className="btn sm danger">Remove</button>
              </ActionForm>
            </div>
          ))}
          <ActionForm action={saveSetting} success="Setting added." reset className="row-form">
            <label className="field"><span>Key</span><input name="key" required pattern="[a-z0-9_.\-]{2,60}" /></label>
            <label className="field grow"><span>Value</span><input name="value" /></label>
            <button className="btn">Add setting</button>
          </ActionForm>
        </div>
      </section>
    </>
  );
}
