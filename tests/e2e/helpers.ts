import { createHmac } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { expect, type Page } from "@playwright/test";

export const PASSWORD = process.env.E2E_PASSWORD || "";
export const STATE_FILE = process.env.E2E_STATE || "test-results/e2e-state.json";
export const EMAILS = { admin: "e2e-admin@siridental.test", writer: "e2e-writer@siridental.test", reviewer: "e2e-reviewer@siridental.test" };

type State = { totp?: Record<string, string> };
export const loadState = (): State => (existsSync(STATE_FILE) ? JSON.parse(readFileSync(STATE_FILE, "utf8")) : {});
export const saveState = (s: State) => writeFileSync(STATE_FILE, JSON.stringify(s));

function base32(s: string) {
  const a = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const c of s.replace(/=+$/, "").toUpperCase()) bits += a.indexOf(c).toString(2).padStart(5, "0");
  const out: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(out);
}

export function totp(secret: string, at = Date.now()) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 30000)));
  const h = createHmac("sha1", base32(secret)).update(counter).digest();
  const o = h[h.length - 1] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

export async function signIn(page: Page, who: keyof typeof EMAILS) {
  await page.goto("/admin/login");
  await page.getByLabel("Work email").fill(EMAILS[who]);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: /sign in/i }).click();
  const secret = loadState().totp?.[who];
  if (secret) {
    await page.locator('input[name="code"]').fill(totp(secret));
    await page.getByRole("button", { name: /verify|continue|sign in/i }).click();
  }
  await expect(page).not.toHaveURL(/\/admin\/login/, { timeout: 20000 });
}

export async function setupAccount(page: Page, who: keyof typeof EMAILS, invite = false) {
  await page.goto(invite ? `/admin/setup?invite=${encodeURIComponent(EMAILS[who])}` : "/admin/setup");
  await page.getByLabel("Full name").fill(`E2E ${who}`);
  await page.getByLabel("Work email").fill(EMAILS[who]);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Confirm password").fill(PASSWORD);
  await page.getByRole("button", { name: /create|accept|continue/i }).click();
}

export async function pasteHtml(page: Page, html: string) {
  const ed = page.locator(".ed-body .ProseMirror");
  await ed.click();
  await ed.evaluate((el, h) => {
    const dt = new DataTransfer();
    dt.setData("text/html", h);
    dt.setData("text/plain", h.replace(/<[^>]+>/g, " "));
    el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
  }, html);
}
