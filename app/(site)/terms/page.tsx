import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { buildMetadata } from "@/lib/seo";

export const metadata: Metadata = buildMetadata({ title: "Terms of use", path: "/terms", description: "The terms for using the Siri Dental website and blog, including how our articles may be used, links to other sites, and the limits of online dental information." });

export default function Terms() {
  return (
    <LegalPage eyebrow="Legal" title="Terms of use" path="/terms" updated="2026-11-26">
      <p>By using this website you agree to these terms. They are short on purpose.</p>
      <h2>Information, not treatment</h2>
      <p>Our articles explain dental topics in general terms. They are not a diagnosis and do not create a dentist and patient relationship. See our <a href="/medical-disclaimer">medical disclaimer</a>.</p>
      <h2>Using our content</h2>
      <p>You are welcome to share links to our articles. Please do not republish them in full without asking us first.</p>
      <h2>Links to other sites</h2>
      <p>We link to trusted sources for further reading. We are not responsible for the content of other websites.</p>
      <h2>Changes</h2>
      <p>We may update these terms. The date at the top shows the latest version.</p>
    </LegalPage>
  );
}
