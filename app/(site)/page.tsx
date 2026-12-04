import type { Metadata } from "next";
import { ComingSoon } from "@/components/ComingSoon";
import { LegacyHome } from "@/components/LegacyHome";
import { buildMetadata } from "@/lib/seo";
import { isComingSoon } from "@/lib/site";

export const metadata: Metadata = isComingSoon
  ? buildMetadata({ title: "Siri Dental | Calm dental care, new website soon", absoluteTitle: true, description: "Siri Dental is a calm dental clinic with 15 branches across Andhra Pradesh and Telangana. No rush, no surprises, every step explained. Read our blog and get notified the day we open.", path: "/" })
  : buildMetadata({ title: "Siri Dental | Calm dental care across Andhra Pradesh and Telangana", absoluteTitle: true, description: "Siri Dental is a calm dental clinic across Andhra Pradesh and Telangana. Check-ups, root canals, braces, implants and smile care. Every step explained, prices told up front.", path: "/", image: "/assets/hero-ending.jpg", imageAlt: "A mint dental chair in a quiet, sunlit treatment room" });

export default function Home() {
  return isComingSoon ? <ComingSoon /> : <LegacyHome />;
}
