import { sql } from "drizzle-orm";
import { db } from "./db";

export async function rateLimit(key: string, max: number, windowSec: number): Promise<boolean> {
  const res = await db().execute(sql`
    insert into rate_limits (key, count, window_start) values (${key}, 1, now())
    on conflict (key) do update set
      count = case when rate_limits.window_start < now() - make_interval(secs => ${windowSec}) then 1 else rate_limits.count + 1 end,
      window_start = case when rate_limits.window_start < now() - make_interval(secs => ${windowSec}) then now() else rate_limits.window_start end
    returning count`);
  const rows = (res as unknown as { rows?: { count: number }[] }).rows ?? (res as unknown as { count: number }[]);
  return Number(rows[0]?.count ?? 0) <= max;
}
