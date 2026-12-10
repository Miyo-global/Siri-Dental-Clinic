import type { Metadata } from "next";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { Steps, VisitAndCallback } from "@/components/site/Miyapur";
import { buildMetadata } from "@/lib/seo";
import { BOOK_STEPS } from "@/lib/miyapur";

export const metadata: Metadata = buildMetadata({
  title: "Book a Visit | Siri Dental Hospital, Miyapur",
  absoluteTitle: true,
  path: "/book",
  description: "Book a visit at Siri Dental Hospital, Allwyn X Roads, Miyapur. Call or WhatsApp 78420 46626, or request a callback and we will confirm a time that suits you.",
});

// ponytail: online slot booking (BookingForm) is off here because it lists the chain branches; Miyapur books by call, WhatsApp or callback.
export default function BookPage() {
  return (
    <>
      <SiteHeader current="book" />
      <main id="main" tabIndex={-1} className="mp">
        <section className="mp-hero" style={{ gridTemplateColumns: "1fr", paddingBottom: 0 }}>
          <div>
            <p className="eyebrow">Book a Visit</p>
            <h1>Book a visit in 4 steps</h1>
            <Steps items={BOOK_STEPS} />
          </div>
        </section>
        <VisitAndCallback heading="Request a time" />
      </main>
      <SiteFooter />
    </>
  );
}
