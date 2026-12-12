"use client";

import { Turnstile, turnstileToken } from "./Turnstile";import { useEffect, useRef, useState } from "react";
import { TREATMENTS, treatmentTitle } from "@/lib/miyapur";
import { getUtm } from "@/lib/utm";
import styles from "./site.module.css";

const ENQUIRE_EVENT = "sd-enquire";
type Enquire = { slug?: string };

function enquire(detail: Enquire) {
  window.dispatchEvent(new CustomEvent<Enquire>(ENQUIRE_EVENT, { detail }));
}

/** "Ask about this": picks the treatment in the enquiry form on the same page. */
export function AskButton({ slug, name }: { slug: string; name: string }) {
  return <button type="button" className="btn btn-ghost" onClick={() => enquire({ slug })} aria-label={`Ask about ${name}`}>Ask about this</button>;
}

/** Goes to the booking page, with the treatment picked when given. */
export function BookButton({ slug, label = "Book a visit" }: { slug?: string; label?: string }) {
  return <a className="btn btn-primary" href={slug ? `/book?service=${encodeURIComponent(slug)}` : "/book"}>{label}</a>;
}

export type LeadResult = { ok?: boolean; message?: string; error?: string };

export async function postLead(body: Record<string, unknown>): Promise<LeadResult> {
  try {
    const res = await fetch("/api/leads", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...body, utm: getUtm(), "cf-turnstile-response": turnstileToken() }),
    });
    const data = (await res.json().catch(() => ({}))) as LeadResult;
    return res.ok && data.ok !== false ? { ...data, ok: true } : { ok: false, error: data.error || "We could not send that just now. Please try again, or message us on WhatsApp." };
  } catch {
    return { ok: false, error: "You seem to be offline. Please try again, or message us on WhatsApp." };
  }
}

const digits = (v: string) => v.replace(/\D/g, "");

export function LeadForm({ id = "enquiry", source = "website" }: { id?: string; source?: "website" }) {
  const form = useRef<HTMLFormElement>(null);
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [error, setError] = useState("");

  useEffect(() => {
    const pick = (slug?: string) => {
      const f = form.current;
      if (f && TREATMENTS.some((t) => t.slug === slug)) (f.elements.namedItem("service") as HTMLSelectElement).value = slug!;
    };
    pick(new URLSearchParams(window.location.search).get("service") ?? undefined);
    const on = (e: Event) => {
      const d = (e as CustomEvent<Enquire>).detail || {};
      pick(d.slug);
      const f = form.current;
      if (!f) return;
      f.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
      (f.elements.namedItem("name") as HTMLInputElement).focus({ preventScroll: true });
    };
    window.addEventListener(ENQUIRE_EVENT, on);
    return () => window.removeEventListener(ENQUIRE_EVENT, on);
  }, []);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = e.currentTarget;
    const fd = new FormData(f);
    const val = (k: string) => String(fd.get(k) || "").trim();
    const name = val("name"), phone = val("phone");
    const problem =
      name.length < 2 ? ["name", "Please tell us your name."] :
      digits(phone).length < 10 ? ["phone", "Please enter a 10-digit mobile number."] :
      fd.get("consent") !== "on" ? ["consent", "Please tick the box so we can contact you."] : null;
    if (problem) {
      setError(problem[1]);
      (f.elements.namedItem(problem[0]) as HTMLElement).focus();
      return;
    }
    setError("");
    setState("sending");
    const t = TREATMENTS.find((x) => x.slug === val("service"));
    const r = await postLead({
      name, phone, source,
      service: t ? treatmentTitle(t) : undefined, message: `Callback request. Preferred time: ${val("time") || "Any time"}`,
      company: val("company"),
    });
    if (r.ok) setState("done");
    else { setState("idle"); setError(r.error || "Something went wrong."); }
  }

  if (state === "done") {
    return (
      <div id={id} className={styles.formDone} role="status" tabIndex={-1} ref={(el) => el?.focus()}>
        <h3>Thank you.</h3>
        <p>We will call you back to confirm a time.</p>
      </div>
    );
  }

  return (
    <form id={id} ref={form} className={styles.form} onSubmit={submit} noValidate aria-describedby={`${id}-err`}>
      <div className={styles.two}>
        <label>Name<input name="name" autoComplete="name" required placeholder="Your name" /></label>
        <label>Phone number<input name="phone" type="tel" autoComplete="tel" inputMode="tel" required placeholder="10-digit mobile" /></label>
      </div>
      <div className={styles.two}>
        <label>Treatment you are asking about
          <select name="service" defaultValue="">
            <option value="">Not sure, a check-up</option>
            {TREATMENTS.map((t) => <option key={t.slug} value={t.slug}>{t.name}</option>)}
          </select>
        </label>
        <label>Preferred time
          <select name="time" defaultValue="Any time">{["Any time", "Morning", "Afternoon", "Evening"].map((x) => <option key={x}>{x}</option>)}</select>
        </label>
      </div>
      <input type="text" name="company" tabIndex={-1} autoComplete="off" aria-hidden="true" className={styles.hp} />
      <label className={styles.check}>
        <input type="checkbox" name="consent" required />
        <span>Siri Dental Hospital may call or WhatsApp me about this visit.</span>
      </label>
      <p id={`${id}-err`} className={styles.err} role="alert" aria-live="assertive">{error}</p>
      <div>
        <Turnstile />
        <button className="btn btn-primary" type="submit" disabled={state === "sending"}>{state === "sending" ? "Sending..." : "Request Callback"}</button>
      </div>
      <p className={styles.fine}>We use your number only to call you back about your visit. Read our <a href="/privacy">Privacy Policy</a>.</p>
    </form>
  );
}
