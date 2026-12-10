import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { buildMetadata } from "@/lib/seo";

export const metadata: Metadata = buildMetadata({ title: "Privacy policy", path: "/privacy", description: "How Siri Dental across Andhra Pradesh and Telangana collects, uses and protects your personal data, including email sign-ups and WhatsApp messages, under India's DPDP Act, 2023." });

export default function Privacy() {
  return (
    <LegalPage eyebrow="Legal" title="Privacy policy" path="/privacy" updated="2026-11-26">
      <p>Siri Dental respects your privacy. This page explains, in plain words, what we collect and why. It is written to follow India&apos;s Digital Personal Data Protection Act, 2023.</p>
      <h2>What we collect</h2>
      <ul>
        <li>Your email address, if you ask us to tell you when we open. We store it with a record of your consent.</li>
        <li>Messages you send us on WhatsApp or by phone, which stay in those apps.</li>
        <li>Basic, anonymous server logs needed to keep the website secure.</li>
      </ul>
      <h2>What we do not do</h2>
      <p>We do not sell your data, we do not run advertising trackers. Besides the cookies the site needs to work, we use Google Analytics (through Google Tag Manager) to count visits and see which pages help.</p>
      <h2>Your rights</h2>
      <p>You can ask us to see, correct or delete your data at any time. Contact the clinic and we will act on it within 30 days.</p>
      <h2>Contact</h2>
      <p>Our grievance officer details will be published here before the clinic opens.</p>
    </LegalPage>
  );
}
