import type { Metadata } from "next";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { LeadForm } from "@/components/site/LeadForm";
import { BOOK_STEPS } from "@/lib/miyapur";
import styles from "@/components/site/site.module.css";
import { buildMetadata } from "@/lib/seo";
import { WHATSAPP_HREF } from "@/lib/services";
import { BUSINESS } from "@/lib/site";

export const metadata: Metadata = buildMetadata({
  title: "Book a Visit | Siri Dental Hospital, Miyapur",
  absoluteTitle: true,
  path: "/book",
  description: "Book a visit at Siri Dental Hospital, Allwyn X Roads, Miyapur. Call or WhatsApp 78420 46626, or request a callback and we will confirm a time that suits you.",
});


// ponytail: online slot booking (BookingForm) lists the chain branches, so Miyapur books by call, WhatsApp or callback.
export default function BookPage() {
  return (
    <>
      <SiteHeader current="book" />
      <main id="main" tabIndex={-1} className={styles.page}>
        <div className={`${styles.enquire} ${styles.flat}`}>
          <div>
            <p className="eyebrow">Book a visit</p>
            <h1 className={styles.h1}>Book a visit in 4 steps</h1>
            <ol className={styles.lede}>{BOOK_STEPS.map((s) => <li key={s}>{s}</li>)}</ol>
            <div className={styles.details}>
              <div><span className="mono">Phone and WhatsApp</span><b><a href={BUSINESS.phoneHref}>{BUSINESS.phone}</a></b></div>
              <div><span className="mono">Address</span><address>{BUSINESS.address}</address></div>
              <div className={styles.row}>
                <a className="btn btn-ghost" href={WHATSAPP_HREF} rel="noopener noreferrer">Message us on WhatsApp</a>
                <a className="btn btn-ghost" href={BUSINESS.maps} target="_blank" rel="noopener noreferrer">Open in Maps</a>
              </div>
            </div>
          </div>
          <div><h2 className="sr">Request a callback</h2><LeadForm /></div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
