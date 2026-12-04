/**
 * Creates or resets the four QA-TEST staff accounts (owner, receptionist, doctor, marketing).
 * Passwords are random and written ONLY to qa-accounts.local.txt (git-ignored). Never commit them.
 *
 *   npx tsx --env-file=.env.development.local scripts/seed-qa.ts
 *
 * Their emails must also be in ADMIN_ALLOWED_EMAILS for sign-in to work.
 */
import { randomBytes, randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { and, eq } from "drizzle-orm";
import { hashPassword } from "better-auth/crypto";
import * as schema from "../lib/db/schema";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");
const db = drizzle(neon(url), { schema });
const domain = process.env.QA_EMAIL_DOMAIN || "siridental.clinic";

const ACCOUNTS = [
  { role: "owner", name: "QA-TEST Owner" },
  { role: "receptionist", name: "QA-TEST Receptionist" },
  { role: "doctor", name: "QA-TEST Doctor" },
  { role: "marketing", name: "QA-TEST Marketing" },
] as const;

const lines: string[] = [`# QA-TEST accounts for ${new URL(url).host.split(".")[0]} (generated ${new Date().toISOString()}). Do not commit.`];
for (const a of ACCOUNTS) {
  const email = `qa-${a.role}@${domain}`;
  const password = randomBytes(12).toString("base64url") + "!9a";
  const hash = await hashPassword(password);
  const [existing] = await db.select({ id: schema.user.id }).from(schema.user).where(eq(schema.user.email, email));
  let id = existing?.id;
  if (id) {
    await db.update(schema.user).set({ role: a.role, active: true, name: a.name, updatedAt: new Date() }).where(eq(schema.user.id, id));
    await db.update(schema.account).set({ password: hash, updatedAt: new Date() })
      .where(and(eq(schema.account.userId, id), eq(schema.account.providerId, "credential")));
  } else {
    id = randomUUID();
    await db.insert(schema.user).values({ id, name: a.name, email, emailVerified: true, role: a.role, active: true });
    await db.insert(schema.account).values({ id: randomUUID(), accountId: id, providerId: "credential", userId: id, password: hash });
  }
  lines.push(`${a.role.padEnd(13)} ${email}  ${password}`);
}
writeFileSync("qa-accounts.local.txt", lines.join("\n") + "\n", { mode: 0o600 });
console.log(`QA accounts ready. Emails: ${ACCOUNTS.map((a) => `qa-${a.role}@${domain}`).join(", ")}. Passwords written to qa-accounts.local.txt`);
