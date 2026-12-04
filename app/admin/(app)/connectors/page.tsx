import { headers } from "next/headers";
import { can } from "@/lib/permissions";
import { requireStaff } from "@/lib/admin/guard";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { CONNECTORS, connectorStatus, TOGGLES_KEY } from "@/lib/crm/connectors";
import { setConnectorEnabled } from "../../_actions/webhooks";
import { ActionForm } from "../../_components/ActionForm";
import { sourceLabel } from "@/lib/crm/format";
import { SoonButton } from "../../_components/Soon";
import { Denied, PageHead, Pill } from "../../_components/ui";
import { CopyButton } from "../webhooks/client";
import css from "./connectors.module.css";

export const metadata = { title: "Connectors", robots: { index: false, follow: false } };

export default async function Connectors() {
  const s = await requireStaff();
  if (!can(s.role, "connectors.manage")) return <Denied what="connectors" />;
  const h = await headers();
  const [tg] = await db().select({ v: schema.settings.value }).from(schema.settings).where(eq(schema.settings.key, TOGGLES_KEY));
  const toggles = (tg?.v as Record<string, boolean> | undefined) ?? {};
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host") ?? "www.siridental.clinic"}`;

  return (
    <>
      <PageHead eyebrow="Admin" title="Connectors" sub="Where leads and payments come from. Keys are set as environment variables in Vercel, never on this page." />
      <div className={css.grid}>
        {CONNECTORS.map((c) => {
          const st = connectorStatus(c);
          return (
            <section key={c.id} className={`card ${st.state === "soon" || st.state === "awaiting" ? "soon-card" : ""}`} aria-labelledby={`c-${c.id}`}>
              <div className="row between">
                <h2 id={`c-${c.id}`}>{c.name}</h2>
                {st.state === "connected" ? <Pill tone="success" icon="●">{c.kind === "builtin" ? "Built in" : "Connected"}</Pill>
                  : st.state === "soon" ? <Pill tone="info" icon="◷">Coming soon</Pill>
                  : st.state === "awaiting" ? <Pill tone="info" icon="◷">Awaiting vendor access</Pill>
                  : <Pill tone="warning" icon="○">Not connected</Pill>}
              </div>
              <p>{c.does}</p>
              {c.sources.length > 0 && <p className="meta">Feeds lead sources: {c.sources.map(sourceLabel).join(", ")}</p>}
              {c.env.length > 0 && (
                <div>
                  <p className="meta">Environment variables</p>
                  <ul className={css.env}>
                    {c.env.map((k) => <li key={k}><code>{k}</code> {st.missing.includes(k) ? <span className="meta">missing</span> : <span className="meta">set</span>}</li>)}
                  </ul>
                </div>
              )}
              {c.path && (
                <div className="row">
                  <code className={css.url}>{origin}{c.path}</code>
                  <CopyButton text={`${origin}${c.path}`} label="Copy URL" />
                </div>
              )}
              <p className="hint">{c.docs}</p>
              {st.state === "not_connected" && (
                <div>
                  <SoonButton what="connector">Connect</SoonButton>
                  <p className="meta">Set the missing variables in Vercel (Project, Settings, Environment Variables), then redeploy.</p>
                </div>
              )}
              {(st.state === "soon" || st.state === "awaiting") && <SoonButton what="connector">Connect</SoonButton>}
              {(c.kind === "env" || c.id === "zapier") && (
                <ActionForm action={setConnectorEnabled} success={toggles[c.id] === false ? `${c.name} switched on.` : `${c.name} switched off.`} className="inline">
                  <input type="hidden" name="id" value={c.id} /><input type="hidden" name="on" value={toggles[c.id] === false ? "1" : "0"} />
                  <span className="meta">{toggles[c.id] === false ? "Switched off: incoming data is logged and ignored." : "Switched on."}</span>
                  <button className="btn sm">{toggles[c.id] === false ? "Switch on" : "Switch off"}</button>
                </ActionForm>
              )}
            </section>
          );
        })}
      </div>
    </>
  );
}
