import { and, desc, gte, ilike, lt, type SQL } from "drizzle-orm";
import { db, schema } from "../db";
import { istLocalToUtc } from "./ist";

export type AuditFilter = { user?: string; action?: string; from?: string; to?: string; page?: string };

const day = (v: string | undefined, end = false) => {
  if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  try {
    const d = istLocalToUtc(`${v}T00:00`);
    return end ? new Date(d.getTime() + 86400000) : d;
  } catch { return null; }
};

export function auditWhere(f: AuditFilter): SQL | undefined {
  const { auditLog } = schema;
  const c: SQL[] = [];
  if (f.user) c.push(ilike(auditLog.userEmail, `%${f.user.replace(/[%_]/g, "")}%`));
  if (f.action) c.push(ilike(auditLog.action, `${f.action.replace(/[%_]/g, "")}%`));
  const from = day(f.from), to = day(f.to, true);
  if (from) c.push(gte(auditLog.createdAt, from));
  if (to) c.push(lt(auditLog.createdAt, to));
  return c.length ? and(...c) : undefined;
}

export const auditRows = (f: AuditFilter, limit: number, offset = 0) =>
  db().select().from(schema.auditLog).where(auditWhere(f)).orderBy(desc(schema.auditLog.createdAt)).limit(limit).offset(offset);
