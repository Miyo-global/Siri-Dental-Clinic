"use client";
import { useEffect, useRef, useState } from "react";
import { BUSINESS } from "@/lib/site";
import { SOON } from "@/lib/coming-soon";
import { CATEGORIES, WHATSAPP_HREF } from "@/lib/services";
import { getUtm } from "@/lib/utm";
import { postLead } from "./LeadForm";
import { siteToast } from "./SiteToast";
import styles from "./site.module.css";

type Msg = { from: "bot" | "me"; text: string; link?: { href: string; label: string } };
type Topic = "Treatments" | "Prices" | "Timings" | "Book a visit" | "Talk to a person";

const TOPICS: Topic[] = ["Treatments", "Prices", "Timings", "Book a visit", "Talk to a person"];
const hours = BUSINESS.hours.map((h) => `${h.days}, ${h.time}`).join("; ");

const GREETING: Msg = {
  from: "bot",
  text: "Hello, this is the Siri Dental assistant. It is a simple menu, not a doctor or an AI. Pick a topic below. For anything else, leave your number and a person from the clinic will reply.",
};

function answer(t: Topic): Msg {
  switch (t) {
    case "Treatments": return { from: "bot", text: `We offer ${CATEGORIES.map((c) => c.name.toLowerCase()).join(", ")}.`, link: { href: "/treatments", label: "See all treatments" } };
    case "Prices": return { from: "bot", text: "Every mouth is different, so we tell you the cost after a check-up and before anything starts. No surprises. Leave your number if you would like a person to call you." };
    case "Timings": return { from: "bot", text: `We are open ${hours}. You can find us at ${BUSINESS.street}, ${BUSINESS.locality}.`, link: { href: "/contact", label: "Contact and directions" } };
    case "Book a visit": return { from: "bot", text: `${SOON.booking} Leave your number below and we will call you to fix a time.` };
    case "Talk to a person": return { from: "bot", text: "A person from the clinic will reply. Leave your number below, or message us on WhatsApp.", link: { href: WHATSAPP_HREF, label: "Message us on WhatsApp" } };
  }
}

export function ChatWidget() {
  const dialog = useRef<HTMLDialogElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const [msgs, setMsgs] = useState<Msg[]>([GREETING]);
  const [asked, setAsked] = useState<Topic[]>([]);
  const [askNumber, setAskNumber] = useState(false);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  // Record first-touch UTM on whichever page the visitor lands on.
  useEffect(() => { getUtm(); }, []);
  useEffect(() => { log.current?.scrollTo({ top: log.current.scrollHeight }); }, [msgs, askNumber]);

  function pick(t: Topic) {
    if (t === "Book a visit") siteToast(SOON.booking);
    setMsgs((m) => [...m, { from: "me", text: t }, answer(t)]);
    setAsked((a) => (a.includes(t) ? a : [...a, t]));
    if (t === "Book a visit" || t === "Talk to a person" || t === "Prices") setAskNumber(true);
  }

  async function leaveNumber(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const name = String(fd.get("name") || "").trim();
    const phone = String(fd.get("phone") || "").trim();
    if (name.length < 2 || phone.replace(/\D/g, "").length < 10) { setError("Please add your name and a 10-digit mobile number."); return; }
    setError("");
    setSending(true);
    const r = await postLead({
      name, phone, source: "chatbot",
      message: asked.length ? `Chat topics: ${asked.join(", ")}` : undefined,
      intent: asked.includes("Book a visit") ? "booking" : undefined,
      company: String(fd.get("company") || ""),
    });
    setSending(false);
    if (!r.ok) { setError(r.error || "Something went wrong."); return; }
    setSent(true);
    setAskNumber(false);
    setMsgs((m) => [...m, { from: "bot", text: `Thank you, ${name}. A person from the clinic will call you back soon.` }]);
  }

  return (
    <>
      <button type="button" className={styles.fab} aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.2 3.6c-.5.4-1.3.1-1.3-.6V16A2.5 2.5 0 0 1 4 13.5z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /></svg>
        <span>Chat with us</span>
      </button>
      {/* Native modal dialog: traps focus, closes on Escape and returns focus to the button. */}
      <dialog ref={dialog} className={styles.chat} aria-labelledby="chat-title" onClick={(e) => { if (e.target === dialog.current) dialog.current.close(); }}>
        <div className={styles.chatHead}>
          <span className={styles.chatAv} aria-hidden="true">SD</span>
          <div>
            <h2 id="chat-title">Siri Dental assistant</h2>
            <p>Simple answers. A person replies to the rest.</p>
          </div>
          <button type="button" className={styles.chatX} aria-label="Close chat" onClick={() => dialog.current?.close()}>&times;</button>
        </div>
        <div ref={log} className={styles.chatLog} role="log" aria-live="polite" aria-label="Conversation">
          {msgs.map((m, i) => (
            <p key={i} className={m.from === "me" ? styles.me : styles.bot}>
              <span className="sr">{m.from === "me" ? "You: " : "Assistant: "}</span>
              {m.text}
              {m.link ? <> <a href={m.link.href} rel={m.link.href.startsWith("http") ? "noopener noreferrer" : undefined}>{m.link.label}</a></> : null}
            </p>
          ))}
        </div>
        {askNumber && !sent ? (
          <form className={styles.chatForm} onSubmit={leaveNumber} noValidate>
            <p className={styles.fine}>Leave your number and a person will call you back.</p>
            <label>Name<input name="name" autoComplete="name" required /></label>
            <label>Phone<input name="phone" type="tel" inputMode="tel" autoComplete="tel" required placeholder="10-digit mobile" /></label>
            <input type="text" name="company" tabIndex={-1} autoComplete="off" aria-hidden="true" className={styles.hp} />
            <p className={styles.err} role="alert">{error}</p>
            <button className="btn btn-primary" type="submit" disabled={sending}>{sending ? "Sending..." : "Call me back"}</button>
          </form>
        ) : null}
        <div className={styles.chips} role="group" aria-label="Quick replies">
          {TOPICS.map((t) => <button key={t} type="button" onClick={() => pick(t)}>{t}</button>)}
        </div>
      </dialog>
    </>
  );
}
