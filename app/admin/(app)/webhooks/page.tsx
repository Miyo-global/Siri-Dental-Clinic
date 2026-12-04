import Link from "next/link";
import { headers } from "next/headers";
import { and, desc, eq, type SQL } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { can } from "@/lib/permissions";
import { requireStaff } from "@/lib/admin/guard";
import { formatIst } from "@/lib/admin/ist";
import { EVENT_LABEL, SAMPLE_DATA } from "@/lib/crm/automation-rules";
import { WEBHOOK_EVENTS } from "@/lib/crm/events";
import { API_VERSION } from "@/lib/crm/webhooks";
import { CATCH_KEY } from "@/lib/crm/connectors";
import { createEndpoint, deleteEndpoint, replayDelivery, rotateCatchHook, rotateEndpointSecret, testEndpoint, updateEndpoint } from "../../_actions/webhooks";
import { ActionForm } from "../../_components/ActionForm";
import { Denied, PageHead, Pill } from "../../_components/ui";
import { CopyButton, SecretForm } from "./client";
import css from "./webhooks.module.css";

export const metadata = { title: "Webhooks", robots: { index: false, follow: false } };

const INCOMING = [
  { path: "/api/webhooks/whatsapp", who: "WhatsApp Cloud API", how: "X-Hub-Signature-256 with META_APP_SECRET" },
  { path: "/api/webhooks/meta", who: "Instagram and Facebook lead ads", how: "X-Hub-Signature-256 with META_APP_SECRET" },
  { path: "/api/webhooks/razorpay", who: "Razorpay", how: "X-Razorpay-Signature with RAZORPAY_WEBHOOK_SECRET" },
  { path: "/api/webhooks/elevenlabs", who: "ElevenLabs voice agent", how: "ElevenLabs-Signature with ELEVENLABS_WEBHOOK_SECRET" },
  { path: "/api/webhooks/generic", who: "Practo, Justdial, Zapier, Make", how: "X-Siri-Signature with GENERIC_WEBHOOK_SECRET" },
  { path: "/api/leads", who: "Site forms and signed partner posts", how: "Same origin, or X-Siri-Signature" },
];

const SNIPPET = `import { createHmac, timingSafeEqual } from "node:crypto";

// rawBody: the request body as a string, before JSON.parse
export function verify(secret, rawBody, headers) {
  const ts = headers["x-siri-timestamp"];
  const sig = headers["x-siri-signature"] || "";
  if (Math.abs(Date.now() / 1000 - Number(ts)) > 300) return false;
  const want = "sha256=" + createHmac("sha256", secret).update(\`\${ts}.\${rawBody}\`).digest("hex");
  return sig.length === want.length && timingSafeEqual(Buffer.from(sig), Buffer.from(want));
}`;

function EventBoxes({ selected = [] }: { selected?: string[] }) {
  return (
    <fieldset className={css.events}>
      <legend>Events</legend>
      <label><input type="checkbox" name="events" value="*" defaultChecked={selected.includes("*")} /> All events</label>
      {WEBHOOK_EVENTS.map((e) => (
        <label key={e}><input type="checkbox" name="events" value={e} defaultChecked={selected.includes(e)} /> {EVENT_LABEL[e]}</label>
      ))}
    </fieldset>
  );
}

const TONE: Record<string, "success" | "error" | "neutral"> = { success: "success", failed: "error", skipped: "neutral" };

export default async function Webhooks({ searchParams }: { searchParams: Promise<{ direction?: string; status?: string }> }) {
  const s = await requireStaff();
  if (!can(s.role, "webhooks.manage")) return <Denied what="webhooks" />;
  const sp = await searchParams;
  const direction = sp.direction === "in" || sp.direction === "out" ? sp.direction : "";
  const status = ["success", "failed", "skipped"].includes(sp.status ?? "") ? sp.status! : "";
  const { webhookEndpoints: ep, webhookDeliveries: dl } = schema;
  const where: SQL[] = [];
  if (direction) where.push(eq(dl.direction, direction));
  if (status) where.push(eq(dl.status, status));

  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host") ?? "www.siridental.clinic"}`;

  const [endpoints, log, [catchRow]] = await Promise.all([
    db().select({ id: ep.id, name: ep.name, url: ep.url, events: ep.events, active: ep.active, version: ep.version, createdAt: ep.createdAt }).from(ep).orderBy(desc(ep.createdAt)),
    db().select({
      id: dl.id, direction: dl.direction, provider: dl.provider, event: dl.event, status: dl.status, responseCode: dl.responseCode,
      error: dl.error, attempts: dl.attempts, createdAt: dl.createdAt, endpoint: ep.name, endpointId: dl.endpointId,
    }).from(dl).leftJoin(ep, eq(ep.id, dl.endpointId)).where(where.length ? and(...where) : undefined).orderBy(desc(dl.createdAt)).limit(50),
    db().select({ v: schema.settings.value }).from(schema.settings).where(eq(schema.settings.key, CATCH_KEY)),
  ]);
  const catchUrl = typeof catchRow?.v === "string" ? `${origin}/api/webhooks/catch/${catchRow.v}` : null;

  return (
    <>
      <PageHead eyebrow="Admin" title="Webhooks" sub="Send CRM events to Zapier, Make or your own systems, and see what vendors send to us." />

      <div className="grid-2">
        <section className="card">
          <h2>Add an endpoint</h2>
          <SecretForm action={createEndpoint} label="Add webhook endpoint" reset>
            <div className="stack">
              <label className="field"><span>Name</span><input name="name" required maxLength={80} placeholder="Zapier: new leads" /></label>
              <label className="field"><span>URL</span><input name="url" type="url" required maxLength={500} placeholder="https://hooks.zapier.com/..." /></label>
              <EventBoxes selected={["lead.created"]} />
              <input type="hidden" name="active" value="1" />
              <div className="row"><button className="btn primary">Add endpoint</button></div>
            </div>
          </SecretForm>
        </section>

        <section className="card">
          <h2>Verifying our signature</h2>
          <p className="sub">Each POST carries <code>X-Siri-Event</code>, <code>X-Siri-Delivery</code>, <code>X-Siri-Timestamp</code>, <code>X-Siri-Version</code> ({API_VERSION}) and <code>X-Siri-Signature</code>. The body is <code>{"{ id, event, api_version, created_at, data }"}</code>. Reject anything older than 5 minutes. Failed deliveries retry twice with backoff (0.25 s, then 1 s) and can be replayed from the log.</p>
          <pre className={css.snippet}>{SNIPPET}</pre>
        </section>
      </div>

      <section className="card">
        <h2>Outgoing endpoints</h2>
        {!endpoints.length ? <p className="meta">No endpoints yet.</p> : (
          <ul className={css.endpoints}>
            {endpoints.map((e) => (
              <li key={e.id}>
                <details className="card">
                  <summary>
                    <strong>{e.name}</strong>
                    {e.active ? <Pill tone="success" icon="●">On</Pill> : <Pill tone="neutral" icon="○">Paused</Pill>}
                    <span className={`${css.url} meta`}>{e.url}</span>
                    <span className="meta">{e.events.includes("*") ? "All events" : `${e.events.length} event${e.events.length === 1 ? "" : "s"}`} · v{e.version}</span>
                  </summary>
                  <ActionForm action={updateEndpoint} success="Endpoint saved." label={`Edit ${e.name}`}>
                    <input type="hidden" name="id" value={e.id} />
                    <div className="stack">
                      <div className="form-grid">
                        <label className="field"><span>Name</span><input name="name" defaultValue={e.name} required maxLength={80} /></label>
                        <label className="field"><span>URL</span><input name="url" type="url" defaultValue={e.url} required maxLength={500} /></label>
                        <label className="field"><span>Status</span>
                          <select name="active" defaultValue={e.active ? "1" : "0"}><option value="1">On</option><option value="0">Paused</option></select>
                        </label>
                      </div>
                      <EventBoxes selected={e.events} />
                      <div className="row"><button className="btn primary sm">Save</button></div>
                    </div>
                  </ActionForm>
                  <div className="row">
                    <ActionForm action={testEndpoint} success="Test delivered." className="inline">
                      <input type="hidden" name="id" value={e.id} /><button className="btn sm">Send test</button>
                    </ActionForm>
                    <SecretForm action={rotateEndpointSecret} label={`Rotate secret for ${e.name}`} confirm="Make a new signing secret? The old one stops working at once.">
                      <input type="hidden" name="id" value={e.id} /><button className="btn sm">Rotate secret</button>
                    </SecretForm>
                    <ActionForm action={deleteEndpoint} success="Endpoint deleted." confirm={`Delete ${e.name}? Its delivery log goes too.`} className="inline">
                      <input type="hidden" name="id" value={e.id} /><button className="btn sm danger">Delete</button>
                    </ActionForm>
                  </div>
                </details>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="grid-2">
        <section className="card">
          <h2>Zapier and Make catch hook</h2>
          <p className="sub">Post leads here from a Zapier or Make scenario. JSON body: <code>{"{ name, phone, email, source, service, message, campaign }"}</code>. The URL is the secret, so keep it private and rotate it if it leaks.</p>
          {catchUrl ? (
            <div className="row"><code className={css.url}>{catchUrl}</code><CopyButton text={catchUrl} label="Copy catch hook URL" /></div>
          ) : <p className="meta">No catch hook yet.</p>}
          <ActionForm action={rotateCatchHook} success={catchUrl ? "New catch hook made. Update Zapier and Make." : "Catch hook made."} confirm={catchUrl ? "Make a new catch hook URL? The old one stops working at once." : undefined} className="inline">
            <button className="btn sm">{catchUrl ? "Rotate URL" : "Make catch hook"}</button>
          </ActionForm>
        </section>
        <section className="card">
          <h2>Sample payloads</h2>
          <p className="sub">What <code>data</code> looks like for each event. Values are examples.</p>
          <div className={css.samples}>
            {WEBHOOK_EVENTS.map((e) => (
              <details key={e}><summary><code>{e}</code> <span className="meta">{EVENT_LABEL[e]}</span></summary>
                <pre className={css.snippet}>{JSON.stringify({ id: "3f1c…", event: e, api_version: API_VERSION, created_at: "2026-12-05T04:30:00.000Z", data: SAMPLE_DATA[e] }, null, 2)}</pre>
              </details>
            ))}
          </div>
        </section>
      </div>

      <section className="card">
        <h2>Incoming endpoints</h2>
        <p className="sub">Give these URLs to each vendor. Secrets live in Vercel environment variables. See <Link href="/admin/connectors">Connectors</Link> for setup.</p>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th scope="col">From</th><th scope="col">URL</th><th scope="col">Signature</th><th scope="col"><span className="sr-only">Copy</span></th></tr></thead>
            <tbody>
              {INCOMING.map((i) => (
                <tr key={i.path}>
                  <td>{i.who}</td><td className={css.url}>{origin}{i.path}</td><td className="meta">{i.how}</td>
                  <td><CopyButton text={`${origin}${i.path}`} label="Copy URL" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card flush">
        <div className="row between" style={{ padding: "16px 16px 0" }}>
          <h2>Delivery log</h2>
          <form className="filters" method="get" aria-label="Filter deliveries">
            <label className="field"><span>Direction</span>
              <select name="direction" defaultValue={direction}><option value="">Both</option><option value="out">Outgoing</option><option value="in">Incoming</option></select>
            </label>
            <label className="field"><span>Status</span>
              <select name="status" defaultValue={status}><option value="">Any</option><option value="success">Success</option><option value="failed">Failed</option><option value="skipped">Skipped</option></select>
            </label>
            <button className="btn sm">Filter</button>
          </form>
        </div>
        {!log.length ? <p className="meta" style={{ padding: 16 }}>No deliveries yet.</p> : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th scope="col">When</th><th scope="col">Direction</th><th scope="col">Endpoint or vendor</th><th scope="col">Event</th><th scope="col">Status</th><th scope="col">Detail</th><th scope="col"><span className="sr-only">Replay</span></th></tr></thead>
              <tbody>
                {log.map((d) => (
                  <tr key={d.id}>
                    <td>{formatIst(d.createdAt)}</td>
                    <td>{d.direction === "in" ? "Incoming" : "Outgoing"}</td>
                    <td>{d.direction === "in" ? d.provider : d.endpoint ?? "Deleted endpoint"}</td>
                    <td><code>{d.event}</code></td>
                    <td><Pill tone={TONE[d.status] ?? "neutral"} icon="•">{d.status}</Pill></td>
                    <td className="meta">{[d.responseCode && `HTTP ${d.responseCode}`, d.attempts > 1 && `${d.attempts} attempts`, d.error].filter(Boolean).join(" · ")}</td>
                    <td>{d.direction === "out" && d.endpointId && d.event !== "test.ping" ? (
                      <ActionForm action={replayDelivery} success="Replayed." className="inline"><input type="hidden" name="id" value={d.id} /><button className="btn sm ghost">Replay</button></ActionForm>
                    ) : null}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
