import { requireStaff } from "@/lib/admin/guard";
import { PageHead, Pill } from "../../_components/ui";
import { SecurityClient } from "./SecurityClient";

export const metadata = { title: "Security", robots: { index: false, follow: false } };

export default async function SecurityPage() {
  const s = await requireStaff();
  return (
    <>
      <PageHead eyebrow="Your account" title="Security" sub={<>Signed in as {s.email}. Sessions end after 12 hours.</>}
        actions={s.mfa ? <Pill tone="success" icon="✓">Two-step sign-in on</Pill> : <Pill tone="warning" icon="!">Two-step sign-in off</Pill>} />
      <SecurityClient enabled={s.mfa} />
    </>
  );
}
