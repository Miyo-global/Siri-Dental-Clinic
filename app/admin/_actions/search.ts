"use server";

import { and, desc, ilike, or } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getStaff } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { patientScope } from "@/lib/crm/scope";

export type Hit = { href: string; label: string; sub: string; kind: "patient" | "lead" };

/** ⌘K people search: patients this person may open, and leads when they can see leads. Read only. */
export async function searchPeople(q: string): Promise<Hit[]> {
  const s = await getStaff();
  const term = String(q ?? "").trim().slice(0, 60);
  if (!s || term.length < 2) return [];
  const like = `%${term.replace(/[%_\\]/g, (c) => `\\${c}`)}%`;
  const digits = term.replace(/\D/g, "");
  const out: Hit[] = [];
  if (can(s.role, "patients.view")) {
    const p = schema.patients;
    const rows = await db().select({ id: p.id, name: p.name, code: p.code, phone: p.phone }).from(p)
      .where(and(or(ilike(p.name, like), ilike(p.code, like), digits.length >= 4 ? ilike(p.phone, `%${digits}%`) : undefined), patientScope(s)))
      .orderBy(desc(p.updatedAt)).limit(8);
    out.push(...rows.map((r) => ({ href: `/admin/patients/${r.id}`, label: r.name, sub: [r.code, r.phone].filter(Boolean).join(" · "), kind: "patient" as const })));
  }
  if (can(s.role, "leads.view")) {
    const l = schema.leads;
    const rows = await db().select({ id: l.id, name: l.name, phone: l.phone, stage: l.stage }).from(l)
      .where(or(ilike(l.name, like), digits.length >= 4 ? ilike(l.phone, `%${digits}%`) : undefined)).orderBy(desc(l.createdAt)).limit(6);
    out.push(...rows.map((r) => ({ href: `/admin/leads/${r.id}`, label: r.name, sub: `Lead · ${r.stage.replace("_", " ")}${r.phone ? ` · ${r.phone}` : ""}`, kind: "lead" as const })));
  }
  return out;
}
