import type { Metadata } from "next";
import { buildMetadata } from "@/lib/seo";
import { BlogIndex } from "./index-page";

export const revalidate = 3600;

export const metadata: Metadata = buildMetadata({
  title: "Dental questions, answered calmly",
  description: "Plain-language dental guides from Siri Dental across Andhra Pradesh and Telangana, reviewed by our dentists. Root canals, braces, implants, kids' teeth, and how to feel less nervous.",
  path: "/blogs",
});

export default function Page() {
  return <BlogIndex page={1} />;
}
