// Shared blocks for Miyapur info pages, in the existing site styles (site.module.css + globals).
import { BUSINESS } from "@/lib/site";
import { WHATSAPP, type QA } from "@/lib/miyapur";
import { LeadForm } from "./LeadForm";
import styles from "./site.module.css";

export const faqJsonLd = (items: QA[]) => ({
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: items.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
});

export function Faqs({ items }: { items: QA[] }) {
  return (
    <div className={styles.grid}>
      {items.map((f) => <article key={f.q} className={styles.card}><h3>{f.q}</h3><p>{f.a}</p></article>)}
    </div>
  );
}

export function Actions() {
  return (
    <div className={styles.actions}>
      <a className="btn btn-primary" href="/book">Book a Visit</a>
      <a className="btn btn-ghost" href={BUSINESS.phoneHref}>Call {BUSINESS.phone}</a>
      <a className="btn btn-ghost" href={WHATSAPP} rel="noopener noreferrer">WhatsApp</a>
    </div>
  );
}

/** Visit details plus the callback form, in the existing enquiry layout. */
export function VisitBlock({ heading = "Visit us in Miyapur", id = "enquiry" }: { heading?: string; id?: string }) {
  return (
    <section className={styles.enquire} aria-labelledby={`${id}-h`}>
      <div>
        <p className="eyebrow">Visit us</p>
        <h2 id={`${id}-h`}>{heading}</h2>
        <div className={styles.details}>
          <div><span className="mono">Address</span><address>{BUSINESS.address}</address></div>
          <div><span className="mono">Phone and WhatsApp</span><b><a href={BUSINESS.phoneHref}>{BUSINESS.phone}</a></b></div>
          <div><span className="mono">Hours</span><b>Please call or WhatsApp to check today&apos;s timings.</b></div>
          <div className={styles.row}>
            <a className="btn btn-ghost" href={BUSINESS.maps} target="_blank" rel="noopener noreferrer">Open in Maps</a>
            <a className="btn btn-ghost" href={BUSINESS.phoneHref}>Call</a>
            <a className="btn btn-ghost" href={WHATSAPP} rel="noopener noreferrer">WhatsApp</a>
          </div>
        </div>
      </div>
      <div><h3 style={{ marginBottom: 16 }}>Request a callback</h3><LeadForm id={id} /></div>
    </section>
  );
}
