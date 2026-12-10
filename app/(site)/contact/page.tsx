import type { Metadata } from "next";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { JsonLd } from "@/components/JsonLd";
import { VisitAndCallback } from "@/components/site/Miyapur";
import { breadcrumbJsonLd, buildMetadata } from "@/lib/seo";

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
      <main id="main" tabIndex={-1} className="mp">
        <section className="mp-hero" style={{ gridTemplateColumns: "1fr", paddingBottom: 0 }}>
          <div>
            <p className="eyebrow">Contact</p>
            <h1>Contact us</h1>
            <p className="sub">Call or WhatsApp us, open directions in Maps, or leave your number and we will call you back. No question is too small.</p>
          </div>
        </section>
        <VisitAndCallback />
      </main>
      <SiteFooter />
    </>
  );
}
