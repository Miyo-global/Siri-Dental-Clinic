import { headers } from "next/headers";
import { can } from "@/lib/permissions";
import { requireStaff } from "@/lib/admin/guard";
import { CONNECTORS, connectorStatus } from "@/lib/crm/connectors";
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
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host") ?? "www.siridental.clinic"}`;

  return (
    <>
      <PageHead eyebrow="Admin" title="Connectors" sub="Where leads and payments come from. Keys are set as environment variables in Vercel, never on this page." />
      <div className={css.grid}>
        {CONNECTORS.map((c) => {
          const st = connectorStatus(c);
          return (
            <section key={c.id} className={`card ${st.state === "soon" ? "soon-card" : ""}`} aria-labelledby={`c-${c.id}`}>
              <div className="row between">
                <h2 id={`c-${c.id}`}>{c.name}</h2>
                {st.state === "connected" ? <Pill tone="success" icon="●">{c.kind === "builtin" ? "Built in" : "Connected"}</Pill>
                  : st.state === "soon" ? <Pill tone="info" icon="◷">Coming soon</Pill>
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
              {st.state === "soon" && <SoonButton what="connector">Connect</SoonButton>}
            </section>
          );
        })}
      </div>
    </>
  );
}
