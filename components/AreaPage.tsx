import { SiteHeader } from "./SiteHeader";
import { SiteFooter } from "./SiteFooter";
import { JsonLd } from "./JsonLd";
import { TreatmentCards } from "./MiyapurHome";
import { ActionButtons, Faqs, faqJsonLd, Rating, VisitAndCallback } from "./site/Miyapur";
import { breadcrumbJsonLd } from "@/lib/seo";
import type { Area } from "@/lib/miyapur";

export function AreaPage({ area, current }: { area: Area; current: "miyapur" | "madinaguda" }) {
  return (
    <>
      <JsonLd data={[breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: area.h1, path: `/${area.slug}` }]), faqJsonLd(area.faqs)]} />
      <SiteHeader current={current} />
      <main id="main" tabIndex={-1} className="mp">
        <section className="mp-hero" style={{ gridTemplateColumns: "1fr" }}>
          <div>
            <p className="eyebrow">Siri Dental Hospital, Allwyn X Roads</p>
            <h1>{area.h1}</h1>
            <p className="sub">{area.intro}</p>
            <Rating />
            <ActionButtons />
          </div>
        </section>
        <section className="mp-sec" aria-label={`About visiting from ${area.name}`}>
          <div className="mp-why" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(260px,1fr))" }}>
            {area.sections.map((s) => <div key={s.h}><h2 style={{ fontSize: 21 }}>{s.h}</h2><p>{s.p}</p></div>)}
          </div>
        </section>
        <section className="mp-sec" aria-labelledby="t-h">
          <h2 id="t-h">Treatments at our Miyapur clinic</h2>
          <TreatmentCards />
        </section>
        <section className="mp-sec" aria-labelledby="faq-h">
          <h2 id="faq-h">Questions</h2>
          <Faqs items={area.faqs} />
        </section>
        <VisitAndCallback />
      </main>
      <SiteFooter />
    </>
  );
}
