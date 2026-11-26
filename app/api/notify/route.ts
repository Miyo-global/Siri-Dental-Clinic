import { NextResponse } from "next/server";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { rateLimit } from "@/lib/ratelimit";

const Body = z.object({ email: z.string().trim().toLowerCase().email().max(254), consent: z.literal(true), source: z.string().max(40).optional(), website: z.string().max(0).optional().nullable() });

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "anon";
  if (!(await rateLimit(`notify:${ip}`, 5, 600))) return NextResponse.json({ error: "Too many tries. Please wait a few minutes." }, { status: 429 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Please enter a valid email and tick the consent box." }, { status: 400 });
  await db().insert(schema.notifySignups).values({ email: parsed.data.email, consent: true, source: parsed.data.source || "coming_soon" }).onConflictDoNothing();
  return NextResponse.json({ ok: true });
}
