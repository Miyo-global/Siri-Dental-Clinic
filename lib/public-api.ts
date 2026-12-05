import { NextResponse } from "next/server";

/** Hosts whose pages may post forms to the public APIs (leads, booking). */
export function allowedHosts(): Set<string> {
  const hosts = ["www.siridental.clinic", "siridental.clinic", "beta.siridental.clinic", "localhost", "127.0.0.1"];
  for (const v of [process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL]) if (v) hosts.push(v.replace(/^https?:\/\//, "").split("/")[0]!);
  return new Set(hosts.map((h) => h.toLowerCase()));
}

export function originHost(origin: string | null): string | null {
  if (!origin) return null;
  try { return new URL(origin).hostname.toLowerCase(); } catch { return null; }
}

export const allowedOrigin = (origin: string | null) => { const h = originHost(origin); return !!h && allowedHosts().has(h); };

export function cors(origin: string | null): Record<string, string> {
  return allowedOrigin(origin) ? { "Access-Control-Allow-Origin": origin!, Vary: "Origin" } : { Vary: "Origin" };
}

export const json = (body: object, status: number, origin: string | null) =>
  NextResponse.json(body, { status, headers: { ...cors(origin), "Cache-Control": "no-store" } });

export function preflight(req: Request, methods: string) {
  const origin = req.headers.get("origin");
  const h = cors(origin);
  if (!h["Access-Control-Allow-Origin"]) return new Response(null, { status: 403, headers: h });
  return new Response(null, { status: 204, headers: { ...h, "Access-Control-Allow-Methods": methods, "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "600" } });
}

export const clientIp = (req: Request) => req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "anon";
