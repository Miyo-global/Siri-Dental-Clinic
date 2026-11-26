import { headers } from "next/headers";
import { db, schema } from "./db";

export async function audit(actor: { userId: string; email: string } | null, action: string, entity: string, entityId?: string | number, detail?: unknown) {
  let ip: string | null = null;
  try { ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || null; } catch {  }
  await db().insert(schema.auditLog).values({
    userId: actor?.userId ?? null, userEmail: actor?.email ?? "system", action, entity,
    entityId: entityId != null ? String(entityId) : null, detail: detail ?? null, ip,
  });
}
