import type { Metadata } from "next";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { JsonLd } from "@/components/JsonLd";
import { BookButton, LeadForm } from "@/components/site/LeadForm";
import styles from "@/components/site/site.module.css";
import { breadcrumbJsonLd, buildMetadata } from "@/lib/seo";
import { WHATSAPP_HREF } from "@/lib/services";
import { BUSINESS } from "@/lib/site";

export const metadata: Metadata = buildMetadata({
  title: "Contact Siri Dental Hospital, Miyapur",
  absoluteTitle: true,
  path: "/contact",
  description: "Contact Siri Dental Hospital at Allwyn X Roads, Miyapur, beside Axis Bank. Call or WhatsApp 78420 46626, open directions in Maps, or request a callback.",
});

export default function ContactPage() {
  return (
    <>
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Contact", path: "/contact" }])} />
      <SiteHeader current="contact" />
      <main id="main" tabIndex={-1} className={styles.page}>
        <div className={`${styles.enquire} ${styles.flat}`}>
          <div>
            <p className="eyebrow">Contact</p>
            <h1 className={styles.h1}>Talk to us.</h1>
            <p className={styles.lede}>Send us a note about what you need and we will call you back. No pressure, and no question is too small.</p>
            <div className={styles.details}>
              <div><span className="mono">Address</span><address>{BUSINESS.address}</address></div>
              <div><span className="mono">Phone and WhatsApp</span><b><a href={BUSINESS.phoneHref}>{BUSINESS.phone}</a></b></div>
              <div><span className="mono">Hours</span><b>Please call or WhatsApp to check today&apos;s timings.</b></div>
              <div className={styles.row}>
                <a className="btn btn-ghost" href={WHATSAPP_HREF} rel="noopener noreferrer">Message us on WhatsApp</a>
                <a className="btn btn-ghost" href={BUSINESS.maps} target="_blank" rel="noopener noreferrer">Open in Maps</a>
                <BookButton label="Book a Visit" />
              </div>
            </div>
          </div>
          <div>
            <h2 className="sr">Request a callback</h2>
            <LeadForm />
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
