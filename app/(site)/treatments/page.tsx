import type { Metadata } from "next";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { JsonLd } from "@/components/JsonLd";
import { AskButton, BookButton, LeadForm } from "@/components/site/LeadForm";
import styles from "@/components/site/site.module.css";
import { breadcrumbJsonLd, buildMetadata } from "@/lib/seo";
import { CATEGORIES, SERVICES, servicesIn, WHATSAPP_HREF } from "@/lib/services";
import { absUrl, BUSINESS, PROD_ORIGIN } from "@/lib/site";

export const metadata: Metadata = buildMetadata({
  title: "Dental treatments across Andhra Pradesh and Telangana",
  path: "/treatments",
  description: "Check-ups, fillings, root canals, implants, braces and aligners, children's dentistry, gum care and whitening at Siri Dental. Every step explained first.",
});

const clinicLd = {
  "@context": "https://schema.org",
  "@type": "MedicalClinic",
  "@id": `${PROD_ORIGIN}/treatments#clinic`,
  name: BUSINESS.name,
  url: absUrl("/treatments"),
  telephone: BUSINESS.phone,
  medicalSpecialty: "Dentistry",
  parentOrganization: { "@id": `${PROD_ORIGIN}/#organization` },
  address: {
    "@type": "PostalAddress", streetAddress: BUSINESS.street, addressLocality: BUSINESS.locality,
    addressRegion: BUSINESS.region, postalCode: BUSINESS.postalCode, addressCountry: BUSINESS.country,
  },
  availableService: SERVICES.map((s) => ({ "@type": "MedicalProcedure", name: s.name, description: s.summary })),
};

export default function TreatmentsPage() {
  return (
    <>
      <JsonLd data={[clinicLd, breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Treatments", path: "/treatments" }])]} />
      <SiteHeader current="treatments" />
      <main id="main" tabIndex={-1} className={styles.page}>
        <p className="eyebrow">Treatments</p>
        <h1 className={styles.h1}>Dental care, explained before we begin.</h1>
        <p className={styles.lede}>Here is everything we offer at Siri Dental. Each treatment starts with a conversation: what we see, what your options are, and what it involves. Ask us about any of them.</p>
        <nav className={`filters ${styles.jump}`} aria-label="Treatment categories">
          {CATEGORIES.map((c) => <a key={c.id} href={`#${c.id}`}>{c.name}</a>)}
        </nav>

        {CATEGORIES.map((c) => (
          <section key={c.id} id={c.id} className={styles.cat} aria-labelledby={`${c.id}-h`}>
            <h2 id={`${c.id}-h`}>{c.name}</h2>
            <p>{c.intro}</p>
            <div className={styles.grid}>
              {servicesIn(c.id).map((s) => (
                <article key={s.slug} className={styles.card}>
                  <h3>{s.name}</h3>
                  <p>{s.summary}</p>
                  <div className={styles.actions}>
                    <AskButton slug={s.slug} name={s.name} />
                    <BookButton slug={s.slug} />
                  </div>
                </article>
              ))}
            </div>
          </section>
        ))}

        <section className={styles.enquire} aria-labelledby="enquire-h">
          <div>
            <p className="eyebrow">Ask us</p>
            <h2 id="enquire-h">Not sure what you need?</h2>
            <p>Tell us a little about it and we will call you back. You can also <a href={WHATSAPP_HREF} rel="noopener noreferrer">message us on WhatsApp</a> or call <a href={BUSINESS.phoneHref}>{BUSINESS.phone}</a>.</p>
          </div>
          <LeadForm />
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
