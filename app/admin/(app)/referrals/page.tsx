import { and, desc, eq, isNotNull, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { can } from "@/lib/permissions";
import { requireStaff } from "@/lib/admin/guard";
import { patientScope } from "@/lib/crm/scope";
import { Denied, Empty, PageHead } from "../../_components/ui";

export const metadata = { title: "Referrals", robots: { index: false, follow: false } };

/** Who sends us patients: the "referred by" field on patient records, grouped. */
export default async function ReferralsPage() {
  const s = await requireStaff();
  if (!can(s.role, "patients.view")) return <Denied what="referrals" />;
  const p = schema.patients;
  const rows = await db().select({ by: sql<string>`trim(${p.referredBy})`, n: sql<number>`count(*)::int`, last: sql<string>`max(${p.createdAt})` })
    .from(p).where(and(isNotNull(p.referredBy), sql`trim(${p.referredBy}) <> ''`, patientScope(s)))
    .groupBy(sql`trim(${p.referredBy})`).orderBy(desc(sql`count(*)`)).limit(200);
  const [{ total }] = await db().select({ total: sql<number>`count(*)::int` }).from(p).where(and(eq(p.source, "referral"), patientScope(s)));
  return (
    <>
      <PageHead eyebrow="Growth" title="Referrals" sub={`${total} ${total === 1 ? "patient" : "patients"} came by referral. Fill in "Referred by" on a patient's record to credit the person.`} />
      <section className="card stack" aria-label="Top referrers">
        {rows.length === 0 ? <Empty title="No referrers recorded yet" /> : (
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Referrers">
            <table className="table">
              <thead><tr><th scope="col">Referred by</th><th scope="col" className="num">Patients</th></tr></thead>
              <tbody>{rows.map((r) => <tr key={r.by}><td>{r.by}</td><td className="num">{r.n}</td></tr>)}</tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
