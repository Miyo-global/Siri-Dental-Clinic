import { LogoMark } from "./Logo";
import { NotifyForm } from "./NotifyForm";
import { BUSINESS } from "@/lib/site";
import styles from "./coming-soon.module.css";

export function ComingSoon() {
  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <div className={styles.page}>
        <div className={styles.ripples} aria-hidden="true">
          <svg viewBox="0 0 600 600">{[60, 120, 180, 240, 296].map((r, i) => <circle key={r} cx="300" cy="300" r={r} style={{ animationDelay: `${-i * 1.6}s` }} />)}</svg>
        </div>
        <header className={styles.top}>
          <span className={styles.brand}><LogoMark size={34} />Siri Dental</span>
          <nav aria-label="Main"><a href="/blogs">Read our blog</a></nav>
        </header>
        <main id="main" className={styles.main}>
          <p className="eyebrow">Siri Dental &middot; Andhra Pradesh and Telangana</p>
          <h1 className={styles.h1}>A calmer dental clinic is almost here.</h1>
          <p className={styles.lede}>No rush, no surprises, and every step explained before we begin. We are getting the rooms ready. Leave your email and we will tell you the day we open.</p>
          <div id="notify"><NotifyForm /></div>
          <div className={styles.actions}>
            <a className="btn btn-ghost" href={BUSINESS.whatsapp} rel="noopener noreferrer">Message us on WhatsApp</a>
            <a className={styles.link} href="/blogs">Read our blog</a>
          </div>
          <section className={styles.details} aria-labelledby="visit-h">
            <h2 id="visit-h" className={styles.h2}>Visit us</h2>
            <div className={styles.cols}>
              <div><p className="eyebrow">Address</p><address>{BUSINESS.street}<br />{BUSINESS.locality}, {BUSINESS.region} {BUSINESS.postalCode}</address></div>
              <div><p className="eyebrow">Phone</p><p><a href={BUSINESS.phoneHref}>{BUSINESS.phone}</a></p></div>
              <div><p className="eyebrow">Hours</p>{BUSINESS.hours.map((h) => <p key={h.days}>{h.days}, {h.time}</p>)}</div>
            </div>
          </section>
        </main>
        <footer className={styles.foot}>
          <nav aria-label="Footer"><a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href="/medical-disclaimer">Medical disclaimer</a></nav>
          <span>&copy; {new Date().getFullYear()} Siri Dental</span>
        </footer>
      </div>
    </>
  );
}
