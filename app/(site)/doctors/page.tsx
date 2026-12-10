import type { Metadata } from "next";
import { and, asc, eq } from "drizzle-orm";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { JsonLd } from "@/components/JsonLd";
import { BookButton } from "@/components/site/LeadForm";
import styles from "@/components/site/site.module.css";
import { breadcrumbJsonLd, buildMetadata } from "@/lib/seo";
import { db, schema } from "@/lib/db";

export const revalidate = 3600;
export const metadata: Metadata = buildMetadata({
  title: "Our dentists",
  path: "/doctors",
  description: "Meet the Siri Dental dentists. Every treatment is explained before it begins.",
});

/** Only doctors the clinic marked "Show on the website" with a confirmed spelling. Nothing is invented here. */
export default async function DoctorsPage() {
  const docs = await db().select({ id: schema.doctors.id, name: schema.doctors.name, specialty: schema.doctors.specialty })
    .from(schema.doctors).where(and(eq(schema.doctors.public, true), eq(schema.doctors.active, true), eq(schema.doctors.nameConfirmed, true)))
    .orderBy(asc(schema.doctors.name)).catch(() => []);
  return (
    <>
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Doctors", path: "/doctors" }])} />
      <SiteHeader current="doctors" />
      <main id="main" tabIndex={-1} className={styles.page}>
        <p className="eyebrow">Doctors</p>
        <h1 className={styles.h1}>The people who look after you.</h1>
        <p className={styles.lede}>Our dentists talk you through what they see and what your options are, before anything begins.</p>
        {docs.length === 0 ? (
          <section className={styles.card}>
            <h2>Profiles are on their way</h2>
            <p>We are confirming each dentist&apos;s details before we publish them here. Call any branch to ask who is in today.</p>
          </section>
        ) : (
          <div className={styles.grid}>
            {docs.map((d) => (
              <article key={d.id} className={styles.card}>
                <h2>{d.name}</h2>
                {d.specialty && <p>{d.specialty}</p>}
              </article>
            ))}
          </div>
        )}
        <p className={styles.actions}><BookButton /></p>
      </main>
      <SiteFooter />
    </>
  );
}
