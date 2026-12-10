import type { Metadata } from "next";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { JsonLd } from "@/components/JsonLd";
import { ActionButtons } from "@/components/site/Miyapur";
import { breadcrumbJsonLd, buildMetadata } from "@/lib/seo";
import { WHY } from "@/lib/miyapur";

export const metadata: Metadata = buildMetadata({
  title: "About Siri Dental Hospital, Miyapur",
  absoluteTitle: true,
  path: "/about",
  description: "Siri Dental Hospital is a dental clinic at Allwyn X Roads, Miyapur, beside Axis Bank. Every step explained in plain words, at your pace.",
});

export default function AboutPage() {
  return (
    <>
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "About", path: "/about" }])} />
      <SiteHeader current="about" />
      <main id="main" tabIndex={-1} className="mp">
        <section className="mp-hero" style={{ gridTemplateColumns: "1fr" }}>
          <div>
            <p className="eyebrow">About</p>
            <h1>About Siri Dental Hospital</h1>
            <p className="sub">Siri Dental Hospital is a dental clinic at Allwyn X Roads, Miyapur, beside Axis Bank. We see patients from Miyapur, Madinaguda, Hafeezpet and nearby areas.</p>
            <ActionButtons />
          </div>
        </section>
        <section className="mp-sec" aria-labelledby="why-h">
          <h2 id="why-h">Why patients choose Siri Dental Hospital</h2>
          <div className="mp-why">{WHY.map((w) => <div key={w.h}><h3>{w.h}</h3><p>{w.p}</p></div>)}</div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
