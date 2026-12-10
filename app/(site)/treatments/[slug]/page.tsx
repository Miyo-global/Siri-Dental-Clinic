import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { JsonLd } from "@/components/JsonLd";
import { ActionButtons, Faqs, faqJsonLd, Steps, VisitAndCallback } from "@/components/site/Miyapur";
import { breadcrumbJsonLd, buildMetadata } from "@/lib/seo";
import { TREATMENTS, treatmentBySlug, treatmentTitle } from "@/lib/miyapur";

export const dynamicParams = false;
export const generateStaticParams = () => TREATMENTS.map((t) => ({ slug: t.slug }));

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const t = treatmentBySlug((await params).slug);
  if (!t) return {};
  return buildMetadata({
    title: `${treatmentTitle(t)} | Siri Dental Hospital, Allwyn X Roads`,
    absoluteTitle: true,
    description: t.intro,
    path: `/treatments/${t.slug}`,
  });
}

export default async function TreatmentPage({ params }: { params: Promise<{ slug: string }> }) {
  const t = treatmentBySlug((await params).slug);
  if (!t) notFound();
  const title = treatmentTitle(t);
  const path = `/treatments/${t.slug}`;
  const lower = t.name.toLowerCase();
  return (
    <>
      <JsonLd data={[
        breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Treatments", path: "/treatments" }, { name: title, path }]),
        faqJsonLd(t.faqs),
      ]} />
      <SiteHeader current="treatments" />
      <main id="main" tabIndex={-1} className="mp">
        <nav className="mp-crumbs" aria-label="Breadcrumb"><a href="/">Home</a><span>/</span><a href="/treatments">Treatments</a><span>/</span><span aria-current="page">{title}</span></nav>
        <section className="mp-hero" style={{ gridTemplateColumns: "1fr" }}>
          <div>
            <p className="eyebrow">Siri Dental Hospital, Allwyn X Roads</p>
            <h1>{title}</h1>
            <p className="sub">{t.intro}</p>
            <ActionButtons book={`Book a ${lower} check-up`} />
          </div>
        </section>

        <section className="mp-sec" aria-labelledby="who-h">
          <h2 id="who-h">Who {lower} can help</h2>
          <ul className="mp-list">{t.helps.map((h) => <li key={h}>{h}</li>)}</ul>
          <p className="mp-note">Only an examination can tell if this treatment is right for you. This page is general information, not a diagnosis.</p>
        </section>

        <section className="mp-sec" aria-labelledby="opt-h">
          <h2 id="opt-h">{t.optionsHeading}</h2>
          <div className="mp-why">{t.options.map((o) => <div key={o.name}><h3>{o.name}</h3><p>{o.text}</p></div>)}</div>
        </section>

        <section className="mp-sec" aria-labelledby="steps-h">
          <h2 id="steps-h">Treatment in {t.steps.length} steps</h2>
          <Steps items={t.steps} />
          <p className="mp-note">We will tell you the expected number of visits and time after a check-up and X-ray.</p>
        </section>

        <section className="mp-sec" aria-labelledby="faq-h">
          <h2 id="faq-h">{t.name} questions</h2>
          <Faqs items={t.faqs} />
        </section>

        <VisitAndCallback heading={`Book a ${lower} check-up in Miyapur`} treatment={title} />
        <p className="mp-note" style={{ marginBottom: 48 }}>This page is general information, not a diagnosis and not a promise of any result.</p>
      </main>
      <SiteFooter />
    </>
  );
}
