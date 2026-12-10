import type { Metadata } from "next";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { JsonLd } from "@/components/JsonLd";
import { TreatmentCards } from "@/components/MiyapurHome";
import { VisitAndCallback } from "@/components/site/Miyapur";
import { breadcrumbJsonLd, buildMetadata } from "@/lib/seo";
import { TREATMENTS, treatmentTitle } from "@/lib/miyapur";
import { absUrl, PROD_ORIGIN } from "@/lib/site";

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
  about: { "@id": `${PROD_ORIGIN}/#organization` },
};

export default function TreatmentsPage() {
  return (
    <>
      <JsonLd data={[listLd, breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Treatments", path: "/treatments" }])]} />
      <SiteHeader current="treatments" />
      <main id="main" tabIndex={-1} className="mp">
        <section className="mp-hero" style={{ gridTemplateColumns: "1fr", paddingBottom: 0 }}>
          <div>
            <p className="eyebrow">Treatments</p>
            <h1>Treatments in Miyapur</h1>
            <p className="sub">Not sure what you need? Come in for a check-up. We look, we explain, and you decide.</p>
          </div>
        </section>
        <section className="mp-sec" style={{ borderTop: 0 }} aria-label="All treatments">
          <TreatmentCards />
        </section>
        <VisitAndCallback />
      </main>
      <SiteFooter />
    </>
  );
}
