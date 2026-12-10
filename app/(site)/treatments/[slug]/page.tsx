import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { JsonLd } from "@/components/JsonLd";
import { Actions, Faqs, faqJsonLd, VisitBlock } from "@/components/site/Info";
import styles from "@/components/site/site.module.css";
import { breadcrumbJsonLd, buildMetadata } from "@/lib/seo";
import { TREATMENTS, treatmentBySlug, treatmentTitle } from "@/lib/miyapur";

export const dynamicParams = false;
export const generateStaticParams = () => TREATMENTS.map((t) => ({ slug: t.slug }));

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const t = treatmentBySlug((await params).slug);
  if (!t) return {};
  return buildMetadata({ title: `${treatmentTitle(t)} | Siri Dental Hospital, Allwyn X Roads`, absoluteTitle: true, description: t.intro, path: `/treatments/${t.slug}` });
}

export default async function TreatmentPage({ params }: { params: Promise<{ slug: string }> }) {
  const t = treatmentBySlug((await params).slug);
  if (!t) notFound();
  const title = treatmentTitle(t);
  const lower = t.name.toLowerCase();
  return (
    <>
      <JsonLd data={[breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Treatments", path: "/treatments" }, { name: title, path: `/treatments/${t.slug}` }]), faqJsonLd(t.faqs)]} />
      <SiteHeader current="treatments" />
      <main id="main" tabIndex={-1} className={styles.page}>
        <p className="eyebrow"><a href="/treatments">Treatments</a></p>
        <h1 className={styles.h1}>{title}</h1>
        <p className={styles.lede}>{t.intro}</p>
        <Actions />

        <section className={styles.cat} aria-labelledby="who-h">
          <h2 id="who-h">Who {lower} can help</h2>
          <ul className={styles.lede}>{t.helps.map((h) => <li key={h}>{h}</li>)}</ul>
          <p>Only an examination can tell if this treatment is right for you. This page is general information, not a diagnosis.</p>
        </section>

        <section className={styles.cat} aria-labelledby="opt-h">
          <h2 id="opt-h">{t.optionsHeading}</h2>
          <div className={styles.grid}>{t.options.map((o) => <article key={o.name} className={styles.card}><h3>{o.name}</h3><p>{o.text}</p></article>)}</div>
        </section>

        <section className={styles.cat} aria-labelledby="steps-h">
          <h2 id="steps-h">Treatment in {t.steps.length} steps</h2>
          <ol className={styles.lede}>{t.steps.map((s) => <li key={s}>{s}</li>)}</ol>
          <p>We will tell you the expected time after a check-up and X-ray.</p>
        </section>

        <section className={styles.cat} aria-labelledby="faq-h">
          <h2 id="faq-h">{t.name} questions</h2>
          <Faqs items={t.faqs} />
        </section>

        <VisitBlock heading={`Book a ${lower} check-up in Miyapur`} />
        <p className={styles.lede}>This page is general information, not a diagnosis and not a promise of any result.</p>
      </main>
      <SiteFooter />
    </>
  );
}
