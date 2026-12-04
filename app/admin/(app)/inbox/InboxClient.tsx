"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { SOON } from "@/lib/coming-soon";
import { markRead, sendReply } from "../../_actions/inbox";
import { toast } from "../../_components/toast";

/** Marks the open thread as read once it is on screen, then refreshes the unread counts. */
export function MarkRead({ kind, id }: { kind: "lead" | "patient"; id: number }) {
  const router = useRouter();
  useEffect(() => {
    markRead(kind, id).then((r) => { if (r.ok) router.refresh(); }).catch(() => {});
  }, [kind, id, router]);
  return null;
}

export function ReplyForm({ kind, id, hasPhone, hasEmail, canned = [], draft = null }: {
  kind: "lead" | "patient"; id: number; hasPhone: boolean; hasEmail: boolean;
  canned?: { id: number; name: string; body: string }[]; draft?: string | null;
}) {
  const [body, setBody] = useState("");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [channel, setChannel] = useState(hasPhone ? "whatsapp" : hasEmail ? "email" : "note");
  return (
    <form
      className="stack"
      aria-label="Reply"
      aria-busy={pending}
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const fd = new FormData(form);
        start(async () => {
          try {
            const r = await sendReply(fd);
            if (!r.ok) return toast(r.error, "error");
            if (r.status === "sent") toast("Sent.", "success");
            else if (r.status === "skipped") toast(`${SOON.connector} Your reply was saved and marked not sent.`, "info");
            else if (r.status === "failed") toast(`Could not send${r.error ? `: ${r.error}` : ""}. The reply is saved in the thread.`, "error");
            else toast("Note saved.", "success");
            form.reset();
            setBody("");
            setChannel(hasPhone ? "whatsapp" : hasEmail ? "email" : "note");
            router.refresh();
          } catch {
            toast("Something went wrong. Please try again.", "error");
          }
        });
      }}
    >
      <fieldset disabled={pending} className="bare stack">
        <input type="hidden" name="kind" value={kind} />
        <input type="hidden" name="id" value={id} />
        <div className="form-grid">
          <label className="field"><span>Send as</span>
            <select name="channel" value={channel} onChange={(e) => setChannel(e.target.value)}>
              <option value="whatsapp" disabled={!hasPhone}>WhatsApp</option>
              <option value="sms" disabled={!hasPhone}>SMS</option>
              <option value="email" disabled={!hasEmail}>Email</option>
              <option value="note">Internal note</option>
            </select>
          </label>
          {channel === "email" && <label className="field"><span>Subject</span><input name="subject" maxLength={200} placeholder="Message from Siri Dental" /></label>}
        </div>
        {(canned.length > 0 || draft) && (
          <div className="row wrap">
            {canned.length > 0 && (
              <label className="field"><span>Canned reply</span>
                <select value="" onChange={(e) => { const t = canned.find((c) => String(c.id) === e.target.value); if (t) setBody(t.body); }}>
                  <option value="">Insert a template</option>
                  {canned.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
            )}
            {draft && <button type="button" className="btn sm" onClick={() => setBody(draft)}>Suggest a reply</button>}
          </div>
        )}
        <label className="field"><span>{channel === "note" ? "Note" : "Message"}</span><textarea name="body" rows={3} maxLength={4000} required value={body} onChange={(e) => setBody(e.target.value)} /></label>
        {draft && body === draft && <p className="meta" role="status">Suggested draft. Read and edit it before you send.</p>}
        <div className="row"><button className="btn primary">{channel === "note" ? "Save note" : "Send"}</button></div>
      </fieldset>
    </form>
  );
}
