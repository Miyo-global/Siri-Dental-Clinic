"use client";
import { useEffect, useRef, useState } from "react";
import { CATEGORIES, SERVICES, serviceBySlug } from "@/lib/services";
import { SOON } from "@/lib/coming-soon";
import { getUtm } from "@/lib/utm";
import { siteToast } from "./SiteToast";
import styles from "./site.module.css";

const ENQUIRE_EVENT = "sd-enquire";
type Enquire = { slug?: string; booking?: boolean };

function enquire(detail: Enquire) {
  window.dispatchEvent(new CustomEvent<Enquire>(ENQUIRE_EVENT, { detail }));
}

/** "Ask about this": picks the treatment in the enquiry form on the same page. */
export function AskButton({ slug, name }: { slug: string; name: string }) {
  return <button type="button" className="btn btn-ghost" onClick={() => enquire({ slug })} aria-label={`Ask about ${name}`}>Ask about this</button>;
}

/** Online booking is not live: toast, then send the visitor to the enquiry form marked as a booking request. */
export function BookButton({ slug, label = "Book a visit" }: { slug?: string; label?: string }) {
  return <button type="button" className="btn btn-primary" onClick={() => { siteToast(SOON.booking); enquire({ slug, booking: true }); }}>{label}</button>;
}

export type LeadResult = { ok?: boolean; message?: string; error?: string };

export async function postLead(body: Record<string, unknown>): Promise<LeadResult> {
  try {
    const res = await fetch("/api/leads", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...body, utm: getUtm() }),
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
  const booking = useRef(false);
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [error, setError] = useState("");

  useEffect(() => {
    const pick = (slug?: string) => {
      const f = form.current;
      if (f && serviceBySlug(slug)) (f.elements.namedItem("service") as HTMLSelectElement).value = slug!;
    };
    pick(new URLSearchParams(window.location.search).get("service") ?? undefined);
    const on = (e: Event) => {
      const d = (e as CustomEvent<Enquire>).detail || {};
      pick(d.slug);
      if (d.booking) booking.current = true;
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
    const name = val("name"), phone = val("phone"), email = val("email");
    const problem =
      name.length < 2 ? ["name", "Please tell us your name."] :
      digits(phone).length < 10 ? ["phone", "Please enter a 10-digit mobile number."] :
      email && !/^\S+@\S+\.\S+$/.test(email) ? ["email", "That email address does not look right."] :
      fd.get("consent") !== "on" ? ["consent", "Please tick the box so we can contact you."] : null;
    if (problem) {
      setError(problem[1]);
      (f.elements.namedItem(problem[0]) as HTMLElement).focus();
      return;
    }
    setError("");
    setState("sending");
    const svc = serviceBySlug(val("service"));
    const r = await postLead({
      name, phone, email: email || undefined, source,
      service: svc?.leadService, message: val("message") || undefined,
      intent: booking.current ? "booking" : undefined,
      company: val("company"),
    });
    if (r.ok) setState("done");
    else { setState("idle"); setError(r.error || "Something went wrong."); }
  }

  if (state === "done") {
    return (
      <div id={id} className={styles.formDone} role="status" tabIndex={-1} ref={(el) => el?.focus()}>
        <h3>Thank you.</h3>
        <p>We will call you back soon.</p>
      </div>
    );
  }

  return (
    <form id={id} ref={form} className={styles.form} onSubmit={submit} noValidate aria-describedby={`${id}-err`}>
      <div className={styles.two}>
        <label>Your name<input name="name" autoComplete="name" required placeholder="Full name" /></label>
        <label>Phone<input name="phone" type="tel" autoComplete="tel" inputMode="tel" required placeholder="10-digit mobile" /></label>
      </div>
      <div className={styles.two}>
        <label>Email <span className={styles.fine}>(optional)</span><input name="email" type="email" autoComplete="email" placeholder="you@example.com" /></label>
        <label>Treatment
          <select name="service" defaultValue="">
            <option value="">Not sure yet</option>
            {CATEGORIES.map((c) => (
              <optgroup key={c.id} label={c.name}>
                {SERVICES.filter((x) => x.category === c.id).map((x) => <option key={x.slug} value={x.slug}>{x.name}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
      </div>
      <label>Message <span className={styles.fine}>(optional)</span><textarea name="message" maxLength={1000} placeholder="For example: a little nervous, prefer evenings" /></label>
      <input type="text" name="company" tabIndex={-1} autoComplete="off" aria-hidden="true" className={styles.hp} />
      <label className={styles.check}>
        <input type="checkbox" name="consent" required />
        <span>You can contact me on WhatsApp or phone about this enquiry.</span>
      </label>
      <p id={`${id}-err`} className={styles.err} role="alert" aria-live="assertive">{error}</p>
      <div>
        <button className="btn btn-primary" type="submit" disabled={state === "sending"}>{state === "sending" ? "Sending..." : "Send enquiry"}</button>
      </div>
      <p className={styles.fine}>Your details go only to Siri Dental. See our <a href="/privacy">privacy policy</a>.</p>
    </form>
  );
}
