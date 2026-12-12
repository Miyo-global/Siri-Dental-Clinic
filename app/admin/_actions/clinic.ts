"use server";

import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { audit } from "@/lib/audit";
import { toPaise } from "@/lib/crm/format";
import { GST_RATES, GSTIN_RE, TREATMENT_CATEGORIES, type ClinicDetails } from "@/lib/crm/patient-utils";
import { slugify } from "@/lib/slug";
import { DENTAL_SAC } from "@/lib/crm/invoice";
import { act, formObj, UserError } from "@/lib/admin/guard";

const { doctors, treatments, settings } = schema;
const optId = z.union([z.literal(""), z.coerce.number().int().positive()]).optional().transform((v) => (v ? v : null));
const opt = (max: number) => z.string().trim().max(max).optional().transform((v) => v || null);
const check = z.string().optional().transform((v) => v === "on" || v === "1");

/** A slug not used by another row of the table. */
async function freeSlug(table: typeof doctors | typeof treatments, base: string, selfId: number | null) {
  const root = slugify(base) || "item";
  for (let i = 0; i < 50; i++) {
    const slug = i ? `${root}-${i + 1}` : root;
    const [hit] = await db().select({ id: table.id }).from(table).where(selfId ? and(eq(table.slug, slug), ne(table.id, selfId)) : eq(table.slug, slug));
    if (!hit) return slug;
  }
  throw new UserError("Could not make a unique name. Try a different one.");
}

export async function saveDoctor(fd: FormData) {
  return act("crm.settings", async (s) => {
    const d = z.object({
      id: optId,
      name: z.string().trim().min(2, "Enter the doctor's name.").max(120),
      specialty: opt(120),
      registrationNo: opt(60),
      nameConfirmed: check,
      active: check,
      public: check,
      userId: z.string().trim().max(64).optional().transform((v) => v || null),
    }).parse(formObj(fd));
    const { id, ...v } = d;
    if (id) {
      const [row] = await db().update(doctors).set(v).where(eq(doctors.id, id)).returning({ id: doctors.id });
      if (!row) throw new UserError("That doctor no longer exists.");
      await audit(s, "doctor.update", "doctor", id, v);
    } else {
      const [row] = await db().insert(doctors).values({ ...v, slug: await freeSlug(doctors, v.name, null) }).returning({ id: doctors.id });
      await audit(s, "doctor.create", "doctor", row.id, v);
    }
  });
}

export async function saveTreatment(fd: FormData) {
  return act("crm.settings", async (s) => {
    const d = z.object({
      id: optId,
      name: z.string().trim().min(2, "Enter the treatment name.").max(120),
      code: z.string().trim().toUpperCase().max(20, "Keep the code under 20 characters.").regex(/^[A-Z0-9-]*$/, "Use letters, numbers and dashes in the code.").optional().transform((v) => v || null),
      category: z.enum(TREATMENT_CATEGORIES, { message: "Pick a category." }),
      price: z.string().max(20),
      hsnSac: z.string().trim().regex(/^\d{4,8}$/, "HSN/SAC is 4 to 8 digits, for example 999312.").optional().transform((v) => v || DENTAL_SAC),
      durationMin: z.union([z.literal(""), z.coerce.number().int().min(5, "Chair time is at least 5 minutes.").max(600, "Chair time is at most 10 hours.")]).optional().transform((v) => (v === "" || v == null ? 30 : v)),
      gstRate: z.coerce.number().int().refine((n) => (GST_RATES as readonly number[]).includes(n), "Pick a GST rate."),
      active: check,
      sort: z.union([z.literal(""), z.coerce.number().int().min(0).max(9999)]).optional().transform((v) => (v === "" || v == null ? 0 : v)),
    }).parse(formObj(fd));
    const pricePaise = toPaise(d.price);
    if (!Number.isFinite(pricePaise) || pricePaise < 0 || pricePaise > 100_000_000) throw new UserError("Enter a valid price in rupees.");
    const { id, name, code, category, gstRate, active, sort, hsnSac, durationMin } = d;
    const v = { name, code, category, gstRate, active, sort, pricePaise, hsnSac, durationMin };
    if (code) {
      const [dup] = await db().select({ id: treatments.id }).from(treatments).where(id ? and(eq(treatments.code, code), ne(treatments.id, id)) : eq(treatments.code, code));
      if (dup) throw new UserError(`Code ${code} is already used by another service.`);
    }
    if (id) {
      const [row] = await db().update(treatments).set(v).where(eq(treatments.id, id)).returning({ id: treatments.id });
      if (!row) throw new UserError("That treatment no longer exists.");
      await audit(s, "treatment.update", "treatment", id, v);
    } else {
      const [row] = await db().insert(treatments).values({ ...v, slug: await freeSlug(treatments, v.name, null) }).returning({ id: treatments.id });
      await audit(s, "treatment.create", "treatment", row.id, v);
    }
  });
}

export async function saveClinic(fd: FormData) {
  return act("crm.settings", async (s) => {
    const t = (max: number) => z.string().trim().max(max).optional().transform((v) => v ?? "");
    const value: ClinicDetails = z.object({
      name: z.string().trim().min(2, "Enter the clinic name.").max(120),
      legalName: t(160),
      gstin: z.string().trim().toUpperCase().optional().transform((v) => v ?? "")
        .refine((v) => !v || GSTIN_RE.test(v), "Enter a valid 15 character GSTIN, or leave it empty."),
      address: t(500),
      phone: t(40),
      email: z.union([z.literal(""), z.string().trim().toLowerCase().email("Enter a valid email.")]).optional().transform((v) => v ?? ""),
      invoicePrefix: z.string().trim().toUpperCase().optional().transform((v) => v || "SD")
        .refine((v) => /^[A-Z0-9]{1,8}$/.test(v), "Invoice prefix can use up to 8 letters and numbers."),
      invoiceFooter: t(1000),
      upiId: z.string().trim().max(80).optional().transform((v) => v ?? "")
        .refine((v) => !v || /^[\w.-]{2,}@[a-zA-Z]{2,}$/.test(v), "Enter a UPI ID like siridental@okhdfc, or leave it empty."),
    }).parse(formObj(fd));
    await db().insert(settings).values({ key: "clinic", value }).onConflictDoUpdate({ target: settings.key, set: { value, updatedAt: new Date() } });
    await audit(s, "clinic.save", "setting", "clinic");
  });
}

export async function saveBranch(fd: FormData) {
  return act("crm.settings", async (s) => {
    const d = z.object({ id: z.coerce.number().int().positive(), phone: opt(40), hours: z.string().trim().min(3, "Enter the opening hours.").max(120), chairs: z.coerce.number().int().min(1, "At least 1 chair.").max(50, "At most 50 chairs."), active: check }).parse(formObj(fd));
    const [row] = await db().update(schema.branches).set({ phone: d.phone, hours: d.hours, chairs: d.chairs, active: d.active }).where(eq(schema.branches.id, d.id)).returning({ id: schema.branches.id });
    if (!row) throw new UserError("That branch no longer exists.");
    await audit(s, "branch.update", "branch", d.id, { hours: d.hours, chairs: d.chairs, active: d.active });
  });
}

export async function addLeave(fd: FormData) {
  return act("crm.settings", async (s) => {
    const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a date.");
    const d = z.object({ doctorId: z.coerce.number().int().positive({ error: "Pick a doctor." }), fromDate: day, toDate: day, reason: opt(200) }).parse(formObj(fd));
    if (d.toDate < d.fromDate) throw new UserError("The last day must be on or after the first day.", "toDate");
    const [row] = await db().insert(schema.doctorLeave).values(d).returning({ id: schema.doctorLeave.id });
    await audit(s, "doctor.leave_add", "doctor", d.doctorId, { leaveId: row.id, from: d.fromDate, to: d.toDate });
  });
}

export async function deleteLeave(fd: FormData) {
  return act("crm.settings", async (s) => {
    const id = z.coerce.number().int().positive().parse(fd.get("id"));
    const [row] = await db().delete(schema.doctorLeave).where(eq(schema.doctorLeave.id, id)).returning({ doctorId: schema.doctorLeave.doctorId });
    if (row) await audit(s, "doctor.leave_delete", "doctor", row.doctorId, { leaveId: id });
  });
}
