import { timingSafeEqual } from "node:crypto";
import { publishDueScheduled } from "@/lib/admin/scheduler";

export const dynamic = "force-dynamic";

function authorised(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const got = Buffer.from(req.headers.get("authorization") || "");
  const want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

export async function GET(req: Request) {
  if (!authorised(req)) return Response.json({ error: "Unauthorised" }, { status: 401 });
  const result = await publishDueScheduled();
  return Response.json({ ok: true, ...result, at: new Date().toISOString() });
}
