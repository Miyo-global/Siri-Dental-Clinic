"use client";
import { useState } from "react";

export function BetaChrome() {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setState("sending");
    const res = await fetch("/api/feedback", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ page: location.pathname, message: fd.get("message"), email: fd.get("email") }) });
    setState(res.ok ? "sent" : "error");
  }
  return (
    <>
      <div className="beta-ribbon" aria-hidden="true">BETA</div>
      <button className="btn btn-ghost fb-btn" type="button" aria-expanded={open} aria-controls="fb-panel" onClick={() => setOpen(!open)}>Feedback</button>
      {open ? (
        <form id="fb-panel" className="fb-panel" onSubmit={submit}>
          <p className="eyebrow">Beta feedback</p>
          <label htmlFor="fb-msg">What did you notice on this page?</label>
          <textarea id="fb-msg" name="message" rows={4} required maxLength={2000} />
          <label htmlFor="fb-email">Your email (optional)</label>
          <input id="fb-email" name="email" type="email" autoComplete="email" />
          <button className="btn btn-primary" type="submit" style={{ marginTop: 14 }} disabled={state === "sending"}>Send feedback</button>
          <p className="status" role="status">{state === "sent" ? "Thanks, saved." : state === "error" ? "Could not save. Try again." : ""}</p>
        </form>
      ) : null}
    </>
  );
}
