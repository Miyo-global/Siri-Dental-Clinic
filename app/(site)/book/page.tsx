import type { Metadata } from "next";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { asc, eq } from "drizzle-orm";
import { BookingForm } from "@/components/site/BookingForm";
import { db, schema } from "@/lib/db";
import styles from "@/components/site/site.module.css";
import { buildMetadata } from "@/lib/seo";
import { WHATSAPP_HREF } from "@/lib/services";
import { BUSINESS } from "@/lib/site";

export const metadata: Metadata = buildMetadata({
  title: "Book a visit",
  path: "/book",
  description: "Pick a Siri Dental branch, a day and a free time. We confirm every visit by call or WhatsApp.",
});

export const revalidate = 3600;

/** Online booking: the visitor picks a free time and the clinic confirms it (status "requested" until then). */
export default async function BookPage() {
  // A database hiccup must not take the page down: visitors can still call or message.
  const branches = await db().select({ id: schema.branches.id, name: schema.branches.name, state: schema.branches.state })
    .from(schema.branches).where(eq(schema.branches.active, true)).orderBy(asc(schema.branches.sort), asc(schema.branches.name))
    .catch((e) => { console.error("[book] branches", e); return []; });
  return (
    <>
      <SiteHeader current="book" />
      <main id="main" tabIndex={-1} className={styles.page}>
        <div className={`${styles.enquire} ${styles.flat}`}>
          <div>
            <p className="eyebrow">Book a visit</p>
            <h1 className={styles.h1}>Pick a time that suits you.</h1>
            <p className={styles.lede}>Choose a branch, a day and a free time. We confirm every request by call or WhatsApp, usually within a few working hours.</p>
            <div className={styles.details}>
              <div><span className="mono">Call</span><b><a href={BUSINESS.phoneHref}>{BUSINESS.phone}</a></b></div>
              <div><span className="mono">Hours</span><b>{BUSINESS.hours[0].days}, {BUSINESS.hours[0].time}</b></div>
              <div className={styles.row}>
                <a className="btn btn-ghost" href={WHATSAPP_HREF} rel="noopener noreferrer">Message us on WhatsApp</a>
                <a className="btn btn-ghost" href="/locations">Find a branch</a>
              </div>
            </div>
          </div>
          <div><h2 className="sr">Booking form</h2>{branches.length
            ? <BookingForm branches={branches} />
            : <div className={styles.formDone} role="status"><h3>Online booking is resting.</h3><p>Please call us on <a href={BUSINESS.phoneHref}>{BUSINESS.phone}</a> or message us on WhatsApp and we will book you in.</p></div>}</div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
