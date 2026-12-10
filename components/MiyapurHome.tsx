import { SiteHeader } from "./SiteHeader";
import { SiteFooter } from "./SiteFooter";
import { JsonLd } from "./JsonLd";
import { ActionButtons, Faqs, faqJsonLd, Rating, Steps, VisitAndCallback } from "./site/Miyapur";
import { BOOK_STEPS, HOME_FAQS, TREATMENTS, treatmentTitle, WHY } from "@/lib/miyapur";

export function TreatmentCards() {
  return (
    <ul className="mp-cards">
      {TREATMENTS.map((t, i) => (
        <li key={t.slug}>
          <a className="mp-card" href={`/treatments/${t.slug}`}>
            <span className="n">{String(i + 1).padStart(2, "0")}</span>
            <h3>{treatmentTitle(t)}</h3>
            <p>{t.card}</p>
            <span className="go">Read more</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

export function MiyapurHome() {
  return (
    <>
      <JsonLd data={faqJsonLd(HOME_FAQS)} />
      <SiteHeader />
      <main id="main" tabIndex={-1} className="mp">
        <section className="mp-hero">
          <div>
            <p className="eyebrow">Siri Dental Hospital, Allwyn X Roads</p>
            <h1>Dentist in Miyapur and Madinaguda</h1>
            <p className="sub">Siri Dental Hospital is at Allwyn X Roads, Miyapur, beside Axis Bank. We explain every step in plain words before treatment starts, and we stop when you raise a hand.</p>
            <Rating />
            <ActionButtons />
          </div>
          {/* ponytail: placeholder until real clinic photos arrive (signboard with Axis Bank first). Never stock patient or AI patient images. */}
          <div className="mp-photo" role="img" aria-label="Clinic photo coming soon">Clinic photo coming soon</div>
        </section>

        <section className="mp-sec" id="treatments" aria-labelledby="t-h">
          <h2 id="t-h">Treatments in Miyapur</h2>
          <p className="lede">Not sure what you need? Come in for a check-up. We look, we explain, and you decide.</p>
          <TreatmentCards />
        </section>

        <section className="mp-sec" aria-labelledby="why-h">
          <h2 id="why-h">Why patients choose Siri Dental Hospital</h2>
          <div className="mp-why">{WHY.map((w) => <div key={w.h}><h3>{w.h}</h3><p>{w.p}</p></div>)}</div>
        </section>

        <section className="mp-sec" aria-labelledby="steps-h">
          <h2 id="steps-h">Book a visit in 4 steps</h2>
          <Steps items={BOOK_STEPS} />
        </section>

        <section className="mp-sec" aria-labelledby="faq-h">
          <h2 id="faq-h">Questions patients ask</h2>
          <Faqs items={HOME_FAQS} />
        </section>

        <VisitAndCallback />
      </main>
      <SiteFooter />
    </>
  );
}
