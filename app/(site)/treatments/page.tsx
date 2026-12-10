import type { Metadata } from "next";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { JsonLd } from "@/components/JsonLd";
import { BookButton } from "@/components/site/LeadForm";
import { VisitBlock } from "@/components/site/Info";
import styles from "@/components/site/site.module.css";
import { breadcrumbJsonLd, buildMetadata } from "@/lib/seo";
import { TREATMENTS, treatmentTitle } from "@/lib/miyapur";
import { absUrl } from "@/lib/site";

export const metadata: Metadata = buildMetadata({
  title: "Dental Treatments in Miyapur | Siri Dental Hospital",
  absoluteTitle: true,
  path: "/treatments",
  description: "Braces, clear aligners, root canal, dental implants, teeth cleaning, kids dentistry, fillings and wisdom tooth removal at Siri Dental Hospital, Allwyn X Roads, Miyapur.",
});

const listLd = {
  "@context": "https://schema.org",
  "@type": "ItemList",
  itemListElement: TREATMENTS.map((t, i) => ({ "@type": "ListItem", position: i + 1, name: treatmentTitle(t), url: absUrl(`/treatments/${t.slug}`) })),
};

export default function TreatmentsPage() {
  return (
    <>
      <JsonLd data={[listLd, breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Treatments", path: "/treatments" }])]} />
      <SiteHeader current="treatments" />
      <main id="main" tabIndex={-1} className={styles.page}>
        <p className="eyebrow">Treatments</p>
        <h1 className={styles.h1}>Treatments in Miyapur</h1>
        <p className={styles.lede}>Not sure what you need? Come in for a check-up. We look, we explain, and you decide.</p>
        <section className={styles.cat} aria-label="All treatments">
          <div className={styles.grid}>
            {TREATMENTS.map((t) => (
              <article key={t.slug} className={styles.card}>
                <h3>{treatmentTitle(t)}</h3>
                <p>{t.card}</p>
                <div className={styles.actions}>
                  <a className="btn btn-ghost" href={`/treatments/${t.slug}`}>Read more</a>
                  <BookButton slug={t.slug} />
                </div>
              </article>
            ))}
          </div>
        </section>
        <VisitBlock />
      </main>
      <SiteFooter />
    </>
  );
}
