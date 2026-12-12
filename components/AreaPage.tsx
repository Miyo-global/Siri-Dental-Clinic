import { SiteHeader } from "./SiteHeader";
import { SiteFooter } from "./SiteFooter";
import { JsonLd } from "./JsonLd";
import { Actions, Faqs, faqJsonLd, VisitBlock } from "./site/Info";
import styles from "./site/site.module.css";
import { breadcrumbJsonLd } from "@/lib/seo";
import { TREATMENTS, treatmentTitle, type Area } from "@/lib/miyapur";

export function AreaPage({ area, current }: { area: Area; current: "miyapur" | "madinaguda" }) {
  return (
    <>
      <JsonLd data={[breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: area.h1, path: `/${area.slug}` }]), faqJsonLd(area.faqs)]} />
      <SiteHeader current={current} />
      <main id="main" tabIndex={-1} className={styles.page}>
        <p className="eyebrow">Siri Dental Hospital, Allwyn X Roads</p>
        <h1 className={styles.h1}>{area.h1}</h1>
        <p className={styles.lede}>{area.intro}</p>
        <p className={styles.lede}><b>4.7 stars, 172 Google reviews</b></p>
        <Actions />
        <section className={styles.cat} aria-label={`Visiting from ${area.name}`}>
          <div className={styles.grid}>{area.sections.map((s) => <article key={s.h} className={styles.card}><h2 style={{ fontSize: 21 }}>{s.h}</h2><p>{s.p}</p></article>)}</div>
        </section>
        <section className={styles.cat} aria-labelledby="t-h">
          <h2 id="t-h">Treatments at our Miyapur clinic</h2>
          <div className={styles.grid}>{TREATMENTS.map((t) => <article key={t.slug} className={styles.card}><h3><a href={`/treatments/${t.slug}`}>{treatmentTitle(t)}</a></h3><p>{t.card}</p></article>)}</div>
        </section>
        <section className={styles.cat} aria-labelledby="faq-h">
          <h2 id="faq-h">Questions</h2>
          <Faqs items={area.faqs} />
        </section>
        <VisitBlock />
      </main>
      <SiteFooter />
    </>
  );
}
