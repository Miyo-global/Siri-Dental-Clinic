import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { audit } from "@/lib/audit";
import { requireStaff } from "@/lib/admin/guard";
import { canSeePatient } from "@/lib/crm/scope";
import { getClinic } from "@/lib/crm/invoice-render";
import { ageFromDob } from "@/lib/crm/patient-utils";
import { formatIstDate } from "@/lib/admin/ist";
import type { Action } from "@/lib/permissions";
import { can } from "@/lib/permissions";
import { PrintButton } from "../../../_components/PrintButton";

/** Loads a patient for a printable page: role check, scope check, 404 for bad ids, audit. */
export async function printablePatient(rawId: string, perm: Action, what: string) {
  const s = await requireStaff();
  const id = Number(rawId);
  if (!Number.isInteger(id) || id < 1 || id > 2_147_483_647) notFound();
  if (!can(s.role, perm)) return { s, denied: true as const };
  if (!(await canSeePatient(s, id))) notFound();
  const [pt] = await db().select().from(schema.patients).where(eq(schema.patients.id, id));
  if (!pt) notFound();
  await audit(s, `${what}.view`, "patient", id);
  return { s, pt, clinic: await getClinic(), denied: false as const };
}

export function Letterhead({ clinic, pt, title, date, back }: {
  clinic: Awaited<ReturnType<typeof getClinic>>; pt: typeof schema.patients.$inferSelect; title: string; date?: Date | string; back: string;
}) {
  const age = ageFromDob(pt.dob);
  return (
    <>
      <div className="row between no-print"><Link className="btn ghost" href={back}>Back to {pt.name}</Link><PrintButton /></div>
      <header className="stack" style={{ borderBottom: "2px solid var(--line)", paddingBottom: 12 }}>
        <div className="row between">
          <div><h1 style={{ margin: 0 }}>{clinic.name}</h1><p className="meta">{clinic.address}</p><p className="meta">{[clinic.phone, clinic.email].filter(Boolean).join(" | ")}</p></div>
          <div style={{ textAlign: "right" }}><p className="eyebrow">{title}</p><p>{formatIstDate(date ?? new Date())}</p></div>
        </div>
        <p><strong>{pt.name}</strong> <span className="meta">{pt.code}{age != null ? `, ${age} years` : ""}{pt.gender ? `, ${pt.gender}` : ""}{pt.phone ? `, ${pt.phone}` : ""}</span></p>
        {pt.allergies && <p><strong>Allergies:</strong> {pt.allergies}</p>}
      </header>
    </>
  );
}
