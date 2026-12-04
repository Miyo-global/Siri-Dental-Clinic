import type { Metadata } from "next";
import { asc, eq } from "drizzle-orm";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { JsonLd } from "@/components/JsonLd";
import { BookButton } from "@/components/site/LeadForm";
import styles from "@/components/site/site.module.css";
import { breadcrumbJsonLd, buildMetadata } from "@/lib/seo";
import { db, schema } from "@/lib/db";
import { BRANCHES } from "@/lib/crm/branches-data";
import { BUSINESS, PROD_ORIGIN } from "@/lib/site";

export const revalidate = 3600;
export const metadata: Metadata = buildMetadata({
  title: "Our 15 branches",
  path: "/locations",
  description: "Siri Dental has 15 branches across Andhra Pradesh and Telangana, open every day from 9:30 AM to 9:00 PM. Find the address, phone and map for your nearest branch.",
});

type B = { name: string; address: string; state: string; pincode: string | null; phone: string | null; hours: string };

async function load(): Promise<B[]> {
  try {
    const rows = await db().select().from(schema.branches).where(eq(schema.branches.active, true)).orderBy(asc(schema.branches.sort), asc(schema.branches.name));
    if (rows.length) return rows;
  } catch { /* fall back to the published list */ }
  return BRANCHES.map((b) => ({ ...b, hours: "9:30 AM to 9:00 PM, all days" }));
}

const fmtPhone = (p: string) => p.replace(/^\+91(\d{5})(\d{5})$/, "+91 $1 $2");
const maps = (b: B) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`Siri Dental ${b.address} ${b.pincode ?? ""}`)}`;

export default async function LocationsPage() {
  const branches = await load();
  const states = [...new Set(branches.map((b) => b.state))];
  const ld = branches.map((b) => ({
    "@context": "https://schema.org", "@type": "Dentist", name: `${BUSINESS.name} ${b.name}`,
    parentOrganization: { "@id": `${PROD_ORIGIN}/#organization` }, telephone: b.phone ?? BUSINESS.phone,
    address: { "@type": "PostalAddress", streetAddress: b.address, addressRegion: b.state, postalCode: b.pincode ?? undefined, addressCountry: "IN" },
  }));
  return (
    <>
      <JsonLd data={[...ld, breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Locations", path: "/locations" }])]} />
      <SiteHeader current="locations" />
      <main id="main" tabIndex={-1} className={styles.page}>
        <p className="eyebrow">Locations</p>
        <h1 className={styles.h1}>{branches.length} branches, one way of caring.</h1>
        <p className={styles.lede}>Every Siri Dental branch is open all days from 9:30 AM to 9:00 PM. Call the branch nearest you, or send one enquiry and we will route it.</p>
        <nav className={`filters ${styles.jump}`} aria-label="States">{states.map((s) => <a key={s} href={`#${s.toLowerCase().replace(/\s+/g, "-")}`}>{s}</a>)}</nav>
        {states.map((st) => (
          <section key={st} id={st.toLowerCase().replace(/\s+/g, "-")} className={styles.cat} aria-labelledby={`${st}-h`}>
            <h2 id={`${st}-h`}>{st}</h2>
            <div className={styles.grid}>
              {branches.filter((b) => b.state === st).map((b) => (
                <article key={b.name} className={styles.card}>
                  <h3>{b.name}</h3>
                  <address>{b.address}{b.pincode ? `, ${b.pincode}` : ""}</address>
                  <p className="mono">{b.hours}</p>
                  <div className={styles.actions}>
                    {b.phone && <a className="btn btn-ghost" href={`tel:${b.phone}`}>Call {fmtPhone(b.phone)}</a>}
                    <a className="btn btn-ghost" href={maps(b)} target="_blank" rel="noopener noreferrer">Directions</a>
                  </div>
                </article>
              ))}
            </div>
          </section>
        ))}
        <p className={styles.actions}><BookButton /></p>
      </main>
      <SiteFooter />
    </>
  );
}
