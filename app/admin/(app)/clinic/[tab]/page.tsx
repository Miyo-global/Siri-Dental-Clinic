import { notFound } from "next/navigation";
import { ClinicSetup, type ClinicTab } from "../ClinicSetup";

export const metadata = { title: "Clinic setup", robots: { index: false, follow: false } };

const TABS: ClinicTab[] = ["doctors", "leave", "branches"];

export default async function ClinicTabPage({ params, searchParams }: { params: Promise<{ tab: string }>; searchParams: Promise<{ doctor?: string }> }) {
  const { tab } = await params;
  if (!TABS.includes(tab as ClinicTab)) notFound();
  return <ClinicSetup tab={tab as ClinicTab} searchParams={searchParams} />;
}
