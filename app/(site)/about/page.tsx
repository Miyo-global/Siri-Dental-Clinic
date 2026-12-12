import type { Metadata } from "next";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { JsonLd } from "@/components/JsonLd";
import { BookButton } from "@/components/site/LeadForm";
import styles from "@/components/site/site.module.css";
import { breadcrumbJsonLd, buildMetadata } from "@/lib/seo";
import { BUSINESS } from "@/lib/site";
import { WHY } from "@/lib/miyapur";

export const metadata: Metadata = buildMetadata({
  title: "About Siri Dental Hospital, Miyapur",
  absoluteTitle: true,
  path: "/about",
  description: "Siri Dental Hospital is a dental clinic at Allwyn X Roads, Miyapur, beside Axis Bank. Every step explained in plain words, at your pace.",
});

const PROMISES = WHY;

export default function AboutPage() {
  return (
    <>
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "About", path: "/about" }])} />
      <SiteHeader current="about" />
      <main id="main" tabIndex={-1} className={styles.page}>
        <p className="eyebrow">About</p>
        <h1 className={styles.h1}>Why patients choose Siri Dental Hospital</h1>
        <p className={styles.lede}>Siri Dental Hospital is at Allwyn X Roads, Miyapur, beside Axis Bank. We explain every step in plain words before treatment starts, and we stop when you raise a hand.</p>
        <div className={styles.grid}>
          {PROMISES.map((x) => <article key={x.h} className={styles.card}><h2>{x.h}</h2><p>{x.p}</p></article>)}
        </div>
        <div className={styles.actions}>
          <a className="btn btn-ghost" href={BUSINESS.maps} target="_blank" rel="noopener noreferrer">Open in Maps</a>
          <a className="btn btn-ghost" href={BUSINESS.phoneHref}>Call {BUSINESS.phone}</a>
          <BookButton label="Book a Visit" />
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
