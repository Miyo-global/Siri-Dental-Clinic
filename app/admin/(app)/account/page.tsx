import { eq } from "drizzle-orm";
import { requireStaff } from "@/lib/admin/guard";
import { db, schema } from "@/lib/db";
import { ROLE_LABEL } from "@/lib/permissions";
import { PageHead } from "../../_components/ui";
import { AccountClient } from "./AccountClient";

export const metadata = { title: "My account", robots: { index: false, follow: false } };

export default async function AccountPage() {
  const s = await requireStaff();
  const [u] = await db().select({ phone: schema.user.phone, prefs: schema.user.prefs }).from(schema.user).where(eq(schema.user.id, s.userId));
  return (
    <>
      <PageHead eyebrow="Your account" title="My account" sub={<>{s.name}, {ROLE_LABEL[s.role]}. Signed in as {s.email}{u?.phone ? ` or ${u.phone}` : ""}. You are signed out after 15 minutes without activity.</>} />
      <AccountClient prefs={u?.prefs ?? {}} />
    </>
  );
}
