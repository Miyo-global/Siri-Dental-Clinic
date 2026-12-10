import { BUSINESS } from "@/lib/site";
import { WHATSAPP, type QA } from "@/lib/miyapur";
import { CallbackForm } from "./CallbackForm";

export function Faqs({ items }: { items: QA[] }) {
  return (
    <div className="mp-faq">
      {items.map((f) => (
        <details key={f.q}><summary>{f.q}</summary><p>{f.a}</p></details>
      ))}
    </div>
  );
}

export const faqJsonLd = (items: QA[]) => ({
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: items.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
});

export function Steps({ items }: { items: string[] }) {
  return <ol className="mp-steps">{items.map((s) => <li key={s}>{s}</li>)}</ol>;
}

export function Rating() {
  return (
    <p className="mp-trust"><span className="stars" aria-hidden="true">★★★★★</span>
      {BUSINESS.rating.value} stars, {BUSINESS.rating.count} Google reviews</p>
  );
}

export function ActionButtons({ book = "Book a Visit" }: { book?: string }) {
  return (
    <div className="mp-btns">
      <a className="btn btn-primary" href="#callback">{book}</a>
      <a className="btn btn-ghost" href={BUSINESS.phoneHref}>Call {BUSINESS.phone}</a>
      <a className="btn btn-ghost" href={WHATSAPP} rel="noopener noreferrer">WhatsApp</a>
    </div>
  );
}

/** Visit card plus the callback form; same block on home, treatment and area pages. */
export function VisitAndCallback({ heading = "Visit us in Miyapur", treatment = "" }: { heading?: string; treatment?: string }) {
  return (
    <section className="mp-sec" id="visit" aria-labelledby="visit-h">
      <h2 id="visit-h">{heading}</h2>
      <div className="mp-visit">
        <div className="mp-vcard">
          <address>{BUSINESS.address}</address>
          <p>Phone and WhatsApp: <a href={BUSINESS.phoneHref}>{BUSINESS.phone}</a></p>
          <p>Opening hours: please call or WhatsApp before you visit to check today&apos;s timings.</p>
          <div className="mp-btns">
            <a className="btn btn-primary" href={BUSINESS.maps} target="_blank" rel="noopener noreferrer">Open in Maps</a>
            <a className="btn btn-ghost" href={BUSINESS.phoneHref}>Call</a>
            <a className="btn btn-ghost" href={WHATSAPP} rel="noopener noreferrer">WhatsApp</a>
          </div>
        </div>
        <div>
          <h3 id="callback-h" style={{ fontSize: "clamp(24px,2.4vw,30px)", marginBottom: 16 }}>Request a callback</h3>
          <CallbackForm treatment={treatment} />
        </div>
      </div>
    </section>
  );
}
