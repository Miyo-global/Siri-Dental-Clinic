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

/**
 * Which appointments a person may see and act on. Same shape as patientScope:
 * front desk and managers see all, a doctor sees their own column, an assistant sees their branches.
 */
export function appointmentScope(s: Who): SQL | undefined {
  const { appointments } = schema;
  if (!can(s.role, "appointments.view")) return sql`false`;
  if (can(s.role, "patients.all")) return undefined;
  if (s.role === "doctor") return sql`${appointments.doctorId} in (select id from doctors where user_id = ${s.userId})`;
  return s.branchIds.length ? inArray(appointments.branchId, s.branchIds) : sql`false`;
}

/** The doctor profile linked to this login, if any. */
export async function ownDoctorId(userId: string): Promise<number | null> {
  const [d] = await db().select({ id: schema.doctors.id }).from(schema.doctors).where(eq(schema.doctors.userId, userId));
  return d?.id ?? null;
}
