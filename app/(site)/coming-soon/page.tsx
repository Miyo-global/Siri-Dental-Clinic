import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ComingSoon } from "@/components/ComingSoon";
import { buildMetadata } from "@/lib/seo";
import { isBeta } from "@/lib/site";

export const metadata: Metadata = buildMetadata({ title: "Siri Dental, Hyderabad | Calm dental clinic, opening soon", absoluteTitle: true, description: "Siri Dental is a calm dental clinic opening soon in Hyderabad. No rush, no surprises, every step explained. Read our blog and get notified the day we open.", path: "/" });

export default function ComingSoonPreview() {
  if (!isBeta) notFound();
  return <ComingSoon />;
}
