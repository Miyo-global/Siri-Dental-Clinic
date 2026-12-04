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
  title: "Contact Siri Dental",
  path: "/contact",
  description: "Contact Siri Dental across Andhra Pradesh and Telangana. Send an enquiry, call or WhatsApp us, and find our address and opening hours. We will call you back soon.",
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
              <div><span className="mono">Branches</span><b><a href="/locations">{BUSINESS.branches} branches in Andhra Pradesh and Telangana</a></b></div>
              <div><span className="mono">Email</span><b><a href={`mailto:${BUSINESS.email}`}>{BUSINESS.email}</a></b></div>
              <div><span className="mono">Call</span><b><a href={BUSINESS.phoneHref}>{BUSINESS.phone}</a></b></div>
              <div><span className="mono">Hours</span>{BUSINESS.hours.map((h) => <b key={h.days}>{h.days}, {h.time}</b>)}</div>
              <div className={styles.row}>
                <a className="btn btn-ghost" href={WHATSAPP_HREF} rel="noopener noreferrer">Message us on WhatsApp</a>
                <BookButton />
              </div>
            </div>
          </div>
          <div>
            <h2 className="sr">Enquiry form</h2>
            <LeadForm />
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
