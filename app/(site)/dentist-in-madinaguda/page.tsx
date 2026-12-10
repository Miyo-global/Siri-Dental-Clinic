import type { Metadata } from "next";
import { AreaPage } from "@/components/AreaPage";
import { buildMetadata } from "@/lib/seo";
import { AREAS } from "@/lib/miyapur";

const area = AREAS[1];
export const metadata: Metadata = buildMetadata({ title: area.title, absoluteTitle: true, description: area.description, path: `/${area.slug}` });

export default function Page() {
  return <AreaPage area={area} current="madinaguda" />;
}
