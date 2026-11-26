import { NextResponse } from "next/server";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { rateLimit } from "@/lib/ratelimit";
import { isBeta } from "@/lib/site";

const Body = z.object({ page: z.string().max(300), message: z.string().trim().min(2).max(2000), email: z.string().trim().email().max(254).optional().or(z.literal("")).nullable() });

export async function POST(req: Request) {
  if (!isBeta) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "anon";
  if (!(await rateLimit(`feedback:${ip}`, 10, 600))) return NextResponse.json({ error: "Too many tries." }, { status: 429 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid feedback." }, { status: 400 });
  await db().insert(schema.feedback).values({ page: parsed.data.page, message: parsed.data.message, email: parsed.data.email || null, userAgent: req.headers.get("user-agent")?.slice(0, 300) || null });
  return NextResponse.json({ ok: true });
}
