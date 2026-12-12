import { cookies } from "next/headers";
import { redirect, unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { getStaff, type StaffSession } from "../auth";
import { assertCan, PermissionError, type Action } from "../permissions";

export const ap = (path = "") => `/admin${path}`;

export async function requireStaff(): Promise<StaffSession> {
  const s = await getStaff();
  if (s) return s;
  const jar = await cookies();
  const hadSession = jar.getAll().some((c) => c.name.endsWith("better-auth.session_token"));
  redirect(hadSession ? "/admin/login?expired=1" : "/admin/login");
}

/** A message for the person. `field` names the form input it belongs to, so the form can show it there. */
export class UserError extends Error {
  constructor(message: string, readonly field?: string) { super(message); }
}

export type Result<T extends object = object> = ({ ok: true } & T) | { ok: false; error: string; field?: string };

function pgCode(e: unknown): string | undefined {
  const any = e as { code?: string; cause?: { code?: string } };
  return any?.code ?? any?.cause?.code;
}

export async function act<T extends object = object>(
  perm: Action | null,
  fn: (s: StaffSession) => Promise<T | void>,
): Promise<Result<T>> {
  try {
    const s = await getStaff();
    if (!s) return { ok: false, error: "Your session has ended. Please sign in again." };
    if (perm) assertCan(s.role, perm);
    const r = await fn(s);
    return { ok: true, ...(r || {}) } as Result<T>;
  } catch (e) {
    unstable_rethrow(e);
    if (e instanceof PermissionError) return { ok: false, error: "You do not have permission to do that." };
    if (e instanceof z.ZodError) {
      const key = e.issues[0]?.path[0];
      // Zod's built-in messages ("Invalid input: expected number...") are not for people; our own ones are.
      const msg = e.issues[0]?.message;
      return { ok: false, error: msg && !/^Invalid (input|option)|^Too (small|big)|^Expected /.test(msg) ? msg : "Please check the form and try again.", ...(typeof key === "string" ? { field: key } : {}) };
    }
    if (e instanceof UserError) return { ok: false, error: e.message, ...(e.field ? { field: e.field } : {}) };
    if (pgCode(e) === "23505") return { ok: false, error: "That slug or name is already in use." };
    console.error("[admin action]", e);
    return { ok: false, error: "Something went wrong. Please try again." };
  }
}

export const formObj = (fd: FormData) => Object.fromEntries(fd.entries());

/** A route id that fits a Postgres integer, else NaN (callers 404 on NaN). Stops "99999999999" turning into a 500. */
export const pgId = (raw: string | undefined) => (/^\d{1,10}$/.test(raw ?? "") && Number(raw) <= 2_147_483_647 ? Number(raw) : NaN);
