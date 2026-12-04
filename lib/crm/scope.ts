import { and, eq, inArray, sql, type SQL } from "drizzle-orm";
import { db, schema } from "../db";
import { can } from "../permissions";
import type { StaffSession } from "../auth";

const { patients } = schema;
type Who = Pick<StaffSession, "role" | "userId" | "branchIds">;

/**
 * Which patients a person may open. Enforced on the server for pages, exports and actions.
 * Receptionists, managers and owners see everyone. A doctor sees patients assigned to them.
 * Anyone else with patients.view (assistant) sees patients of their branches.
 */
export function patientScope(s: Who): SQL | undefined {
  if (can(s.role, "patients.all")) return undefined;
  if (!can(s.role, "patients.view")) return sql`false`;
  if (s.role === "doctor") return sql`${patients.doctorId} in (select id from doctors where user_id = ${s.userId})`;
  return s.branchIds.length ? inArray(patients.branchId, s.branchIds) : sql`false`;
}

export async function canSeePatient(s: Who, patientId: number): Promise<boolean> {
  const [r] = await db().select({ id: patients.id }).from(patients).where(and(eq(patients.id, patientId), patientScope(s)));
  return !!r;
}
