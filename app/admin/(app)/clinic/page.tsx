import { ClinicSetup } from "./ClinicSetup";

export const metadata = { title: "Clinic setup", robots: { index: false, follow: false } };

export default function ClinicPage({ searchParams }: { searchParams: Promise<{ doctor?: string }> }) {
  return <ClinicSetup tab="details" searchParams={searchParams} />;
}
