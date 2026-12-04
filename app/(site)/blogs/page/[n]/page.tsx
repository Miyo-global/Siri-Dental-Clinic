import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { buildMetadata } from "@/lib/seo";
import { BlogIndex } from "../../index-page";

export const revalidate = 3600;
export const generateStaticParams = async () => [];

export async function generateMetadata({ params }: { params: Promise<{ n: string }> }): Promise<Metadata> {
  const { n } = await params;
  return buildMetadata({
    title: `Dental questions, answered calmly, page ${n}`,
    description: `Page ${n} of the Siri Dental blog: plain-language dental guides from Siri Dental, reviewed by our dentists, on treatments, comfort, family and everyday care.`,
    path: `/blogs/page/${n}`,
  });
}

export default async function Page({ params }: { params: Promise<{ n: string }> }) {
  const { n } = await params;
  const page = Number(n);
  if (!Number.isInteger(page) || page < 1) notFound();
  if (page === 1) permanentRedirect("/blogs");
  return <BlogIndex page={page} />;
}
