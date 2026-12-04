"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { AutomationAction, AutomationCondition } from "@/lib/db/schema";
import type { CrmEvent } from "@/lib/crm/events";
import { LEAD_STAGES } from "@/lib/crm/format";
import { ACTION_LABEL, EVENT_FIELDS, EVENT_LABEL, EVENT_LIST, OPS, SAMPLE_DATA, describeAction, matches } from "@/lib/crm/automation-rules";
import { qaSample, saveAutomation } from "../../_actions/automations";
import { SoonButton } from "../../_components/Soon";
import { toast } from "../../_components/toast";
import css from "./automations.module.css";

type Staff = { id: string; name: string };
export type Initial = { id?: number; name: string; trigger: CrmEvent; active: boolean; conditions: AutomationCondition[]; actions: AutomationAction[] };
type ActionType = AutomationAction["type"];

const BLANK: Record<ActionType, AutomationAction> = {
  assign: { type: "assign", userId: "" },
  set_stage: { type: "set_stage", stage: "contacted" },
  add_tag: { type: "add_tag", tag: "" },
  send_whatsapp: { type: "send_whatsapp", template: "Hi {{name}}, " },
  send_sms: { type: "send_sms", body: "Hi {{name}}, " },
  send_email: { type: "send_email", subject: "", body: "Hi {{name}},\n\n" },
  notify_staff: { type: "notify_staff", message: "" },
  webhook: { type: "webhook", url: "https://" },
  book_appointment: { type: "book_appointment" },
};

export function Builder({ initial, staff }: { initial: Initial; staff: Staff[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [name, setName] = useState(initial.name);
  const [trigger, setTrigger] = useState<CrmEvent>(initial.trigger);
  const [active, setActive] = useState(initial.active);
  const [conds, setConds] = useState<AutomationCondition[]>(initial.conditions);
  const [acts, setActs] = useState<AutomationAction[]>(initial.actions);
  const [sample, setSample] = useState(() => JSON.stringify(SAMPLE_DATA[initial.trigger], null, 2));
  const [test, setTest] = useState<{ error?: string; matched?: boolean; lines?: string[] } | null>(null);

  const fields = EVENT_FIELDS[trigger];
  const staffName = (id: string) => staff.find((s) => s.id === id)?.name ?? "nobody yet";

  const setCond = (i: number, patch: Partial<AutomationCondition>) => setConds((c) => c.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const setAct = (i: number, a: AutomationAction) => setActs((c) => c.map((x, j) => (j === i ? a : x)));
  const move = (i: number, d: -1 | 1) => setActs((c) => {
    const n = [...c]; const k = i + d;
    if (k < 0 || k >= n.length) return c;
    [n[i], n[k]] = [n[k]!, n[i]!];
    return n;
  });

  function runTest() {
    let data: Record<string, unknown>;
    try { data = JSON.parse(sample); } catch { setTest({ error: "The sample is not valid JSON." }); return; }
    const matched = matches(conds, data);
    setTest({ matched, lines: matched ? acts.map((a) => (a.type === "assign" ? `Assign the lead to ${staffName(a.userId)}` : describeAction(a, data))) : [] });
  }

  function loadQa() {
    start(async () => {
      const r = await qaSample(trigger).catch(() => null);
      if (!r || !r.ok) { toast(r && !r.ok ? r.error : "Could not load QA-TEST data.", "error"); return; }
      setSample(JSON.stringify(r.data, null, 2)); setTest(null);
      toast("Loaded the newest QA-TEST record. Press Run test.", "success");
    });
  }

  function save() {
    const fd = new FormData();
    if (initial.id) fd.set("id", String(initial.id));
    fd.set("name", name); fd.set("trigger", trigger); fd.set("active", active ? "1" : "0");
    fd.set("conditions", JSON.stringify(conds)); fd.set("actions", JSON.stringify(acts));
    start(async () => {
      const r = await saveAutomation(fd).catch(() => ({ ok: false as const, error: "Something went wrong. Please try again." }));
      if (!r.ok) { toast(r.error, "error"); return; }
      toast("Automation saved.", "success");
      if (!initial.id) router.push(`/admin/automations/${r.id}`); else router.refresh();
    });
  }

  return (
    <div className="stack">
      <section className="card">
        <h2>When</h2>
        <div className="form-grid">
          <label className="field"><span>Name</span><input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} required /></label>
          <label className="field"><span>Trigger</span>
            <select value={trigger} onChange={(e) => {
              const t = e.target.value as CrmEvent;
              setTrigger(t); setSample(JSON.stringify(SAMPLE_DATA[t], null, 2)); setTest(null);
            }}>
              {EVENT_LIST.map((ev) => <option key={ev} value={ev}>{EVENT_LABEL[ev]}</option>)}
            </select>
          </label>
          <label className="field inline span-2"><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /><span>Active</span></label>
        </div>
      </section>

      <section className="card">
        <h2>Only if</h2>
        <p className="sub">All conditions must match. Leave empty to run every time.</p>
        <ol className={css.rows}>
          {conds.map((c, i) => (
            <li key={i} className={css.row}>
              <label className="field"><span>Field</span>
                <select value={c.field} onChange={(e) => setCond(i, { field: e.target.value })}>
                  {!fields.some((f) => f.id === c.field) && <option value={c.field}>{c.field || "Choose"}</option>}
                  {fields.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
                </select>
              </label>
              <label className="field"><span>Test</span>
                <select value={c.op} onChange={(e) => setCond(i, { op: e.target.value as AutomationCondition["op"] })}>
                  {OPS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                </select>
              </label>
              <label className="field"><span>Value</span><input value={c.value} onChange={(e) => setCond(i, { value: e.target.value })} placeholder={c.field === "source" ? "practo,justdial" : ""} /></label>
              <button type="button" className="btn sm ghost" onClick={() => setConds((x) => x.filter((_, j) => j !== i))} aria-label={`Remove condition ${i + 1}`}>Remove</button>
            </li>
          ))}
        </ol>
        <button type="button" className="btn sm" onClick={() => setConds((x) => [...x, { field: fields[0]?.id ?? "source", op: "eq", value: "" }])}>Add condition</button>
      </section>

      <section className="card">
        <h2>Then</h2>
        <p className="sub">Runs in order. Messages can use {"{{name}}"}, {"{{service}}"} and {"{{source}}"}.</p>
        <ol className={css.rows}>
          {acts.map((a, i) => (
            <li key={i} className={css.action}>
              <div className={css.row}>
                <p className={css.stepHead}><span className={css.stepNo}>{i + 1}</span> {ACTION_LABEL[a.type]}</p>
                <ActionInputs a={a} staff={staff} onChange={(n) => setAct(i, n)} />
                <div className={css.tools}>
                  <button type="button" className="btn sm ghost" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move action ${i + 1} up`}>Up</button>
                  <button type="button" className="btn sm ghost" onClick={() => move(i, 1)} disabled={i === acts.length - 1} aria-label={`Move action ${i + 1} down`}>Down</button>
                  <button type="button" className="btn sm ghost" onClick={() => setActs((x) => x.filter((_, j) => j !== i))} aria-label={`Remove action ${i + 1}`}>Remove</button>
                </div>
              </div>
            </li>
          ))}
        </ol>
        <p className="meta">Add a step</p>
        <div className={css.stepButtons}>
          {(Object.keys(BLANK) as ActionType[]).filter((t) => t !== "book_appointment").map((t) => (
            <button key={t} type="button" className="btn sm" onClick={() => setActs((x) => [...x, BLANK[t]])}>+ {ACTION_LABEL[t]}</button>
          ))}
          <SoonButton what="appointments" className="btn sm is-soon">+ {ACTION_LABEL.book_appointment} <span className="soon-tag">Soon</span></SoonButton>
        </div>
      </section>

      <section className="card">
        <h2>Test with sample data</h2>
        <p className="sub">Checks the conditions against this sample and lists what would happen. Nothing is sent or changed.</p>
        <label className="field"><span>Sample event data (JSON)</span>
          <textarea rows={6} value={sample} onChange={(e) => setSample(e.target.value)} className={css.mono} spellCheck={false} />
        </label>
        <div className="row">
          <button type="button" className="btn" onClick={loadQa} disabled={pending}>Use newest QA-TEST record</button>
          <button type="button" className="btn primary" onClick={runTest}>Run test</button>
        </div>
        {test && (
          <div role="status" className={css.result}>
            {test.error ? <p className="meta">{test.error}</p>
              : !test.matched ? <p>Conditions do not match. Nothing would run.</p>
              : !test.lines?.length ? <p>Conditions match, but there are no actions.</p>
              : <><p>Conditions match. These actions would run:</p><ol>{test.lines.map((l, i) => <li key={i}>{l}</li>)}</ol></>}
          </div>
        )}
      </section>

      <div className="row">
        <button type="button" className="btn primary" onClick={save} disabled={pending} aria-busy={pending}>{pending ? "Saving" : "Save automation"}</button>
      </div>
    </div>
  );
}

function ActionInputs({ a, staff, onChange }: { a: AutomationAction; staff: Staff[]; onChange: (a: AutomationAction) => void }) {
  switch (a.type) {
    case "assign":
      return (
        <label className="field"><span>Staff member</span>
          <select value={a.userId} onChange={(e) => onChange({ ...a, userId: e.target.value })}>
            <option value="">Choose</option>
            {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
      );
    case "set_stage":
      return (
        <label className="field"><span>Stage</span>
          <select value={a.stage} onChange={(e) => onChange({ ...a, stage: e.target.value })}>
            {LEAD_STAGES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        </label>
      );
    case "add_tag":
      return <label className="field"><span>Tag</span><input value={a.tag} maxLength={40} onChange={(e) => onChange({ ...a, tag: e.target.value })} /></label>;
    case "send_whatsapp":
      return <label className="field"><span>WhatsApp message</span><textarea rows={3} maxLength={1000} value={a.template} onChange={(e) => onChange({ ...a, template: e.target.value })} /></label>;
    case "send_sms":
      return <label className="field"><span>SMS text</span><textarea rows={2} maxLength={480} value={a.body} onChange={(e) => onChange({ ...a, body: e.target.value })} /></label>;
    case "send_email":
      return (
        <div className="stack">
          <label className="field"><span>Subject</span><input value={a.subject} maxLength={200} onChange={(e) => onChange({ ...a, subject: e.target.value })} /></label>
          <label className="field"><span>Email text</span><textarea rows={4} maxLength={5000} value={a.body} onChange={(e) => onChange({ ...a, body: e.target.value })} /></label>
        </div>
      );
    case "notify_staff":
      return <label className="field"><span>Note for staff</span><input value={a.message} maxLength={500} onChange={(e) => onChange({ ...a, message: e.target.value })} /></label>;
    case "book_appointment":
      return <p className="meta">Booking is coming soon. This step is skipped when the automation runs.</p>;
    case "webhook":
      return <label className="field"><span>https URL</span><input type="url" value={a.url} maxLength={500} onChange={(e) => onChange({ ...a, url: e.target.value })} /></label>;
  }
}
