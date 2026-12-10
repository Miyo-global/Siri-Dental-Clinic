import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ComingSoon } from "@/components/ComingSoon";
import { buildMetadata } from "@/lib/seo";
import { isBeta } from "@/lib/site";

export const metadata: Metadata = buildMetadata({ title: "Siri Dental Hospital, Miyapur | New website soon", absoluteTitle: true, description: "Siri Dental Hospital is a dental clinic at Allwyn X Roads, Miyapur, beside Axis Bank. Every step explained. Read our blog and get notified the day the new website opens.", path: "/" });

export default function ComingSoonPreview() {
  if (!isBeta) notFound();
  return <ComingSoon />;
}
