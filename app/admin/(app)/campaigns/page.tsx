import { asc, desc } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { can } from "@/lib/permissions";
import { requireStaff } from "@/lib/admin/guard";
import { formatIst } from "@/lib/admin/ist";
import { LEAD_SOURCES, LEAD_STAGES, sourceLabel, stageLabel } from "@/lib/crm/format";
import { createCampaign, saveTemplate, sendCampaign } from "../../_actions/campaigns";
import { ActionForm } from "../../_components/ActionForm";
import { Denied, Empty, PageHead, Pill } from "../../_components/ui";

export const metadata = { title: "Campaigns", robots: { index: false, follow: false } };

const CH = [{ id: "whatsapp", label: "WhatsApp" }, { id: "sms", label: "SMS" }, { id: "email", label: "Email" }];
const chLabel = (c: string) => CH.find((x) => x.id === c)?.label ?? c;

export default async function CampaignsPage() {
  const s = await requireStaff();
  if (!can(s.role, "campaigns.manage")) return <Denied what="campaigns" />;
  const { templates, campaigns, branches } = schema;
  const [tpls, cmps, brs] = await Promise.all([
    db().select().from(templates).orderBy(asc(templates.name)),
    db().select().from(campaigns).orderBy(desc(campaigns.createdAt)).limit(50),
    db().select({ id: branches.id, name: branches.name }).from(branches).orderBy(asc(branches.name)),
  ]);
  const branchName = (id?: number) => brs.find((b) => b.id === id)?.name;
  const tplName = (id: number | null) => tpls.find((t) => t.id === id)?.name ?? "Deleted template";

  return (
    <>
      <PageHead eyebrow="Growth" title="Campaigns and templates"
        sub="Campaigns only reach people who agreed to offers on that channel. Everyone else is skipped and counted." />

      <section className="card stack" aria-labelledby="c-h">
        <h2 id="c-h">Campaigns</h2>
        {cmps.length === 0 ? <Empty title="No campaigns yet">Create one below from a template.</Empty> : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th scope="col">Name</th><th scope="col">Channel</th><th scope="col">Audience</th><th scope="col">Status</th><th scope="col" className="num">Sent</th><th scope="col" className="num">Skipped, no consent</th><th scope="col"><span className="sr-only">Action</span></th></tr></thead>
              <tbody>
                {cmps.map((c) => {
                  const a = c.audience;
                  const aud = [a.kind === "leads" ? "Leads" : "Patients", a.stage && stageLabel(a.stage), a.source && sourceLabel(a.source), branchName(a.branchId)].filter(Boolean).join(", ");
                  return (
                    <tr key={c.id}>
                      <td><strong>{c.name}</strong><div className="meta">{tplName(c.templateId)}</div></td>
                      <td>{chLabel(c.channel)}</td>
                      <td>{aud}</td>
                      <td>{c.status === "sent" ? <Pill tone="success" icon="✓">Sent {c.sentAt ? formatIst(c.sentAt) : ""}</Pill> : c.status === "sending" ? <Pill tone="info" icon="•">Sending</Pill> : <Pill tone="neutral" icon="○">Draft</Pill>}</td>
                      <td className="num">{c.sentCount}</td>
                      <td className="num">{c.skippedCount}</td>
                      <td>{c.status === "draft" && (
                        <ActionForm action={sendCampaign} success="Campaign sent." confirm={`Send "${c.name}" now? Only people with consent will get it.`} className="inline">
                          <input type="hidden" name="id" value={c.id} />
                          <button className="btn sm primary">Send</button>
                        </ActionForm>
                      )}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {tpls.length > 0 && (
          <details className="summary-box">
            <summary className="btn">New campaign</summary>
            <ActionForm action={createCampaign} success="Campaign saved as a draft." reset label="New campaign">
              <div className="form-grid">
                <label className="field"><span>Name</span><input name="name" required maxLength={100} placeholder="Diwali check-up reminder" /></label>
                <label className="field"><span>Template</span><select name="templateId" required>{tpls.filter((t) => t.active).map((t) => <option key={t.id} value={t.id}>{t.name} ({chLabel(t.channel)})</option>)}</select></label>
                <label className="field"><span>Send to</span><select name="kind" defaultValue="leads"><option value="leads">Leads</option><option value="patients">Patients</option></select></label>
                <label className="field"><span>Lead stage (leads only)</span><select name="stage" defaultValue=""><option value="">Any stage</option>{LEAD_STAGES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></label>
                <label className="field"><span>Source</span><select name="source" defaultValue=""><option value="">Any source</option>{LEAD_SOURCES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></label>
                <label className="field"><span>Branch</span><select name="branchId" defaultValue=""><option value="">All branches</option>{brs.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
              </div>
              <div><button className="btn primary">Save draft</button></div>
            </ActionForm>
          </details>
        )}
      </section>

      <section className="card stack" aria-labelledby="t-h">
        <h2 id="t-h">Templates</h2>
        <p className="meta">Used by campaigns and as canned replies in the inbox. Write {"{name}"} for the first name.</p>
        {tpls.length === 0 ? <Empty title="No templates yet" /> : (
          <ul className="list">
            {tpls.map((t) => (
              <li key={t.id}>
                <details>
                  <summary className="link"><strong>{t.name}</strong> <span className="meta">{chLabel(t.channel)}{t.active ? "" : ", off"}</span></summary>
                  <ActionForm action={saveTemplate} success="Template saved." label={`Edit ${t.name}`}>
                    <input type="hidden" name="id" value={t.id} />
                    <TemplateFields t={t} />
                  </ActionForm>
                </details>
              </li>
            ))}
          </ul>
        )}
        <details className="summary-box">
          <summary className="btn">New template</summary>
          <ActionForm action={saveTemplate} success="Template saved." reset label="New template"><TemplateFields /></ActionForm>
        </details>
      </section>
    </>
  );
}

function TemplateFields({ t }: { t?: { name: string; channel: string; subject: string | null; body: string; active: boolean } }) {
  return (
    <>
      <div className="form-grid">
        <label className="field"><span>Name</span><input name="name" required maxLength={80} defaultValue={t?.name} /></label>
        <label className="field"><span>Channel</span><select name="channel" defaultValue={t?.channel ?? "whatsapp"}>{CH.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></label>
        <label className="field span-2"><span>Email subject (email only)</span><input name="subject" maxLength={150} defaultValue={t?.subject ?? ""} /></label>
        <label className="field span-2"><span>Message</span><textarea name="body" rows={4} required maxLength={1000} defaultValue={t?.body} /></label>
        <label className="field"><span>Status</span><select name="active" defaultValue={t?.active === false ? "off" : "on"}><option value="on">In use</option><option value="off">Off</option></select></label>
      </div>
      <div><button className="btn primary">Save template</button></div>
    </>
  );
}
