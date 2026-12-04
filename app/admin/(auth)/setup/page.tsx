import { sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db, schema } from "@/lib/db";
import { getStaff } from "@/lib/auth";
import { SetupForm } from "./SetupForm";

export const metadata = { title: "Set up account", robots: { index: false, follow: false } };

export default async function SetupPage({ searchParams }: { searchParams: Promise<{ invite?: string }> }) {
  if (await getStaff().catch(() => null)) redirect("/admin");
  const [{ n }] = await db().select({ n: sql<number>`count(*)::int` }).from(schema.user);
  const { invite } = await searchParams;
  return (
    <main id="main" className="center-page">
      <div className="card narrow auth-card">
        <p className="eyebrow">Siri Dental Streamline OS</p>
        <h1>{n === 0 ? "Create the first admin" : "Accept your invite"}</h1>
        <p className="sub">
          {n === 0
            ? "No accounts exist yet. The first person to set up becomes the admin. Your email must be on the staff allow-list."
            : "Use the email an admin invited. Accounts can only be created by invitation."}
        </p>
        <SetupForm email={invite || ""} />
      </div>
    </main>
  );
}
