import type { Metadata } from "next";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { JsonLd } from "@/components/JsonLd";
import { BookButton } from "@/components/site/LeadForm";
import styles from "@/components/site/site.module.css";
import { breadcrumbJsonLd, buildMetadata } from "@/lib/seo";
import { BUSINESS } from "@/lib/site";

export const metadata: Metadata = buildMetadata({
  title: "About Siri Dental",
  path: "/about",
  description: "Siri Dental runs 15 branches across Andhra Pradesh and Telangana. Calm care, clear prices and every step explained before we begin.",
});

const PROMISES = [
  { h: "Explained first", p: "Before any treatment, we show you what we see and talk through your options and costs." },
  { h: "Written estimates", p: "You get the price in writing before work starts. No surprises at the counter." },
  { h: "Open every day", p: `All branches are open ${BUSINESS.hours[0].time}, including Sundays.` },
  { h: "Your records, protected", p: "We keep patient records private, ask for consent before messages, and log who opens a record." },
];

export default function AboutPage() {
  return (
    <>
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "About", path: "/about" }])} />
      <SiteHeader current="about" />
      <main id="main" tabIndex={-1} className={styles.page}>
        <p className="eyebrow">About</p>
        <h1 className={styles.h1}>Dental care that takes its time.</h1>
        <p className={styles.lede}>Siri Dental has {BUSINESS.branches} branches across Andhra Pradesh and Telangana. Wherever you visit, you get the same calm, unhurried care.</p>
        <div className={styles.grid}>
          {PROMISES.map((x) => <article key={x.h} className={styles.card}><h2>{x.h}</h2><p>{x.p}</p></article>)}
        </div>
        <div className={styles.actions}>
          <a className="btn btn-ghost" href="/locations">Find a branch</a>
          <a className="btn btn-ghost" href={BUSINESS.phoneHref}>Call {BUSINESS.phone}</a>
          <BookButton />
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
