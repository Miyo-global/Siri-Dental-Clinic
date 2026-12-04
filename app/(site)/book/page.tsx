import type { Metadata } from "next";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { LeadForm } from "@/components/site/LeadForm";
import styles from "@/components/site/site.module.css";
import { buildMetadata } from "@/lib/seo";
import { WHATSAPP_HREF } from "@/lib/services";
import { BUSINESS } from "@/lib/site";

export const metadata: Metadata = buildMetadata({
  title: "Book a visit",
  path: "/book",
  description: "Online booking at Siri Dental is coming soon. Send an enquiry, call or WhatsApp us and we will fix a time with you.",
});

/** Booking is out of scope: this page takes an enquiry (a lead) and never writes an appointment. */
export default function BookPage() {
  return (
    <>
      <SiteHeader current="book" />
      <main id="main" tabIndex={-1} className={styles.page}>
        <div className={`${styles.enquire} ${styles.flat}`}>
          <div>
            <p className="eyebrow">Book a visit</p>
            <h1 className={styles.h1}>Online booking is coming soon.</h1>
            <p className={styles.lede}>Until then, tell us what you need and when suits you. Our team will call you back to fix a time.</p>
            <div className={styles.details}>
              <div><span className="mono">Call</span><b><a href={BUSINESS.phoneHref}>{BUSINESS.phone}</a></b></div>
              <div><span className="mono">Hours</span><b>{BUSINESS.hours[0].days}, {BUSINESS.hours[0].time}</b></div>
              <div className={styles.row}>
                <a className="btn btn-ghost" href={WHATSAPP_HREF} rel="noopener noreferrer">Message us on WhatsApp</a>
                <a className="btn btn-ghost" href="/locations">Find a branch</a>
              </div>
            </div>
          </div>
          <div><h2 className="sr">Enquiry form</h2><LeadForm /></div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
