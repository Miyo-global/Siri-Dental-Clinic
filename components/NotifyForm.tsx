"use client";
import { useState } from "react";

export function NotifyForm({ source = "coming_soon" }: { source?: string }) {
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [msg, setMsg] = useState("");
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setState("sending");
    const res = await fetch("/api/notify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: fd.get("email"), consent: fd.get("consent") === "on", source, website: fd.get("website") }) });
    const data = await res.json().catch(() => ({}));
    setState(res.ok ? "done" : "error");
    setMsg(res.ok ? "Thank you. We will email you once, the day we open." : data.error || "Something went wrong. Please try again.");
  }
  if (state === "done") return <p role="status" style={{ marginTop: 28, fontWeight: 600, color: "var(--deep)" }}>{msg}</p>;
  return (
    <form onSubmit={submit} style={{ marginTop: 28, maxWidth: 520 }} noValidate={false}>
      <label htmlFor="notify-email" className="sr">Email address</label>
      <div className="search" style={{ marginTop: 0 }}>
        <input id="notify-email" name="email" type="email" required autoComplete="email" placeholder="you@example.com" />
        <button className="btn btn-primary" type="submit" disabled={state === "sending"}>Notify me</button>
      </div>
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: "absolute", left: -9999 }} />
      <label style={{ display: "flex", gap: 10, alignItems: "flex-start", marginTop: 12, fontSize: 15, color: "var(--text-secondary)" }}>
        <input type="checkbox" name="consent" required style={{ width: 20, height: 20, marginTop: 2 }} />
        <span>Yes, email me when Siri Dental opens. Nothing else, and I can unsubscribe any time.</span>
      </label>
      <p role="status" style={{ marginTop: 8, color: "#B42318", fontSize: 15 }}>{state === "error" ? msg : ""}</p>
    </form>
  );
}
