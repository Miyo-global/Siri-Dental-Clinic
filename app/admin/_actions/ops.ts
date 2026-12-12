"use server";

import { and, eq, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { audit } from "@/lib/audit";
import { act, formObj, UserError } from "@/lib/admin/guard";
import { canSeePatient } from "@/lib/crm/scope";
import { toPaise } from "@/lib/crm/format";
import { addMonths, EXPENSE_CATEGORIES, REVIEW_SOURCES, REVIEW_STATUSES } from "@/lib/crm/clinical";
import { can } from "@/lib/permissions";
import { istLocalToUtc } from "@/lib/admin/ist";

const id = z.coerce.number().int().positive();
const optId = z.union([z.literal(""), id]).optional().transform((v) => v || null);
const opt = (max: number) => z.string().trim().max(max).optional().transform((v) => v || null);
const day = (msg: string) => z.string().regex(/^\d{4}-\d{2}-\d{2}$/, msg).refine((v) => !Number.isNaN(Date.parse(`${v}T00:00:00Z`)), msg);
function money(v: string | undefined, field: string, required = true) {
  if (!v && !required) return 0;
  const p = toPaise(v ?? "");
  if (!v || !Number.isFinite(p) || p < 0 || p > 1_000_000_000) throw new UserError("Enter a valid amount in rupees.", field);
  return p;
}

/* ---------------- Inventory */

export async function saveInventoryItem(fd: FormData) {
  return act("crm.settings", async (s) => {
    const d = z.object({
      id: optId, name: z.string().trim().min(1, "Name the item.").max(120), unit: z.string().trim().min(1).max(20).default("pcs"),
      qty: z.coerce.number({ message: "Enter the quantity." }).int("Use whole numbers.").min(0, "Quantity cannot be negative.").max(1_000_000),
      minQty: z.coerce.number().int("Use whole numbers.").min(0).max(1_000_000).default(0), cost: z.string().max(20).optional(),
    }).parse(formObj(fd));
    const v = { name: d.name, unit: d.unit, qty: d.qty, minQty: d.minQty, costPaise: money(d.cost, "cost", false) };
    if (d.id) await db().update(schema.inventoryItems).set(v).where(eq(schema.inventoryItems.id, d.id));
    const rid = d.id ?? (await db().insert(schema.inventoryItems).values({ ...v, createdBy: s.userId }).returning({ id: schema.inventoryItems.id }))[0].id;
    await audit(s, d.id ? "inventory.update" : "inventory.create", "inventory", rid, v);
  });
}

/** Stock in (+) or used (-). Never below zero. */
export async function adjustStock(fd: FormData) {
  return act("appointments.edit", async (s) => {
    const d = z.object({ id, delta: z.coerce.number().int("Use whole numbers.").refine((n) => n !== 0 && Math.abs(n) <= 100000, "Enter a number other than 0.") }).parse(formObj(fd));
    const [r] = await db().update(schema.inventoryItems).set({ qty: sql`${schema.inventoryItems.qty} + ${d.delta}` })
      .where(and(eq(schema.inventoryItems.id, d.id), sql`${schema.inventoryItems.qty} + ${d.delta} >= 0`)).returning({ qty: schema.inventoryItems.qty });
    if (!r) throw new UserError("Not enough stock for that.", "delta");
    await audit(s, "inventory.adjust", "inventory", d.id, { delta: d.delta, qty: r.qty });
  });
}

/* ---------------- Expenses */

export async function addExpense(fd: FormData) {
  return act("crm.settings", async (s) => {
    const d = z.object({ spentOn: day("Pick the date."), category: z.enum(EXPENSE_CATEGORIES, { message: "Pick a category." }), vendor: opt(120), amount: z.string().max(20), note: opt(500) }).parse(formObj(fd));
    if (d.spentOn > new Date().toISOString().slice(0, 10)) throw new UserError("The date cannot be in the future.", "spentOn");
    const [r] = await db().insert(schema.expenses).values({ spentOn: d.spentOn, category: d.category, vendor: d.vendor, amountPaise: money(d.amount, "amount"), note: d.note, createdBy: s.userId }).returning({ id: schema.expenses.id });
    await audit(s, "expense.create", "expense", r.id, { category: d.category });
  });
}

export async function deleteExpense(fd: FormData) {
  return act("crm.settings", async (s) => {
    const rid = id.parse(fd.get("id"));
    const [r] = await db().delete(schema.expenses).where(eq(schema.expenses.id, rid)).returning();
    if (r) await audit(s, "expense.delete", "expense", rid, r);
  });
}

/* ---------------- Reviews */

export async function addReview(fd: FormData) {
  return act("leads.edit", async (s) => {
    const d = z.object({
      name: z.string().trim().min(1, "Enter the reviewer's name.").max(120),
      rating: z.coerce.number().int().min(1, "Rating is 1 to 5.").max(5, "Rating is 1 to 5."),
      source: z.enum(REVIEW_SOURCES.map((x) => x.id) as ["google"]), body: opt(2000), patientId: optId,
    }).parse(formObj(fd));
    if (d.patientId && !(await canSeePatient(s, d.patientId))) throw new UserError("You do not have access to that patient.");
    const [r] = await db().insert(schema.reviews).values({ ...d, createdBy: s.userId }).returning({ id: schema.reviews.id });
    await audit(s, "review.create", "review", r.id, { rating: d.rating, source: d.source });
  });
}

export async function setReviewStatus(fd: FormData) {
  return act("leads.edit", async (s) => {
    const d = z.object({ id, status: z.enum(REVIEW_STATUSES.map((x) => x.id) as ["new"]) }).parse(formObj(fd));
    await db().update(schema.reviews).set({ status: d.status }).where(eq(schema.reviews.id, d.id));
    await audit(s, "review.status", "review", d.id, { status: d.status });
  });
}

/* ---------------- Memberships */

export async function saveMembershipPlan(fd: FormData) {
  return act("crm.settings", async (s) => {
    const d = z.object({ id: optId, name: z.string().trim().min(1, "Name the plan.").max(80), price: z.string().max(20), months: z.coerce.number().int().min(1, "At least 1 month.").max(60, "At most 60 months."), benefits: opt(2000) }).parse(formObj(fd));
    const v = { name: d.name, pricePaise: money(d.price, "price"), months: d.months, benefits: d.benefits, active: fd.get("active") === "on" };
    if (d.id) await db().update(schema.membershipPlans).set(v).where(eq(schema.membershipPlans.id, d.id));
    const rid = d.id ?? (await db().insert(schema.membershipPlans).values({ ...v, createdBy: s.userId }).returning({ id: schema.membershipPlans.id }))[0].id;
    await audit(s, d.id ? "membership_plan.update" : "membership_plan.create", "membership_plan", rid, v);
  });
}

export async function enrollMember(fd: FormData) {
  return act("patients.edit", async (s) => {
    const d = z.object({ patientId: id, planId: id, startsOn: day("Pick the start date.") }).parse(formObj(fd));
    if (!(await canSeePatient(s, d.patientId))) throw new UserError("You do not have access to this patient.");
    const [p] = await db().select().from(schema.membershipPlans).where(and(eq(schema.membershipPlans.id, d.planId), eq(schema.membershipPlans.active, true)));
    if (!p) throw new UserError("That plan is not available.", "planId");
    const endsOn = addMonths(d.startsOn, p.months);
    const [r] = await db().insert(schema.memberships).values({ patientId: d.patientId, planId: p.id, startsOn: d.startsOn, endsOn, createdBy: s.userId }).returning({ id: schema.memberships.id });
    await audit(s, "membership.create", "patient", d.patientId, { membershipId: r.id, plan: p.name, endsOn });
  });
}

/* ---------------- Tasks */

export async function addTask(fd: FormData) {
  return act("crm.view", async (s) => {
    const d = z.object({
      title: z.string().trim().min(1, "Write the task.").max(200),
      due: z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Pick a valid date and time.")]).optional(),
      assignedTo: z.string().max(64).optional().transform((v) => v || null), patientId: optId,
    }).parse(formObj(fd));
    if (d.patientId && !(await canSeePatient(s, d.patientId))) throw new UserError("You do not have access to that patient.");
    const [r] = await db().insert(schema.tasks).values({ title: d.title, dueAt: d.due ? istLocalToUtc(d.due) : null, assignedTo: can(s.role, "users.manage") && d.assignedTo ? d.assignedTo : s.userId, patientId: d.patientId }).returning({ id: schema.tasks.id });
    await audit(s, "task.create", "task", r.id, { title: d.title });
  });
}

export async function toggleTask(fd: FormData) {
  return act("crm.view", async (s) => {
    const rid = id.parse(fd.get("id"));
    const mine = can(s.role, "users.manage") ? undefined : or(eq(schema.tasks.assignedTo, s.userId), sql`${schema.tasks.assignedTo} is null`);
    const [r] = await db().update(schema.tasks).set({ done: sql`not ${schema.tasks.done}` }).where(and(eq(schema.tasks.id, rid), mine)).returning({ done: schema.tasks.done });
    if (!r) throw new UserError("That task is not yours or no longer exists.");
    await audit(s, r.done ? "task.done" : "task.reopen", "task", rid);
  });
}
