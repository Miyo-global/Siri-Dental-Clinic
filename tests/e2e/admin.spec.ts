import { expect, test, type Browser } from "@playwright/test";
import { neon } from "@neondatabase/serverless";
import { EMAILS, PASSWORD, loadState, pasteHtml, saveState, setupAccount, signIn, totp } from "./helpers";

test.describe.configure({ mode: "serial" });
test.skip(!PASSWORD, "set E2E_PASSWORD to run admin e2e");

const sql = neon(process.env.DATABASE_URL || "postgres://x");
const stamp = Date.now().toString(36);
const slug = `e2e-calm-cleaning-${stamp}`;
const slug2 = `${slug}-renamed`;
const words = (n: number) => Array.from({ length: n }, (_, i) => (i % 10 === 9 ? "teeth." : ["calm", "gentle", "clean", "teeth", "visit"][i % 5])).join(" ");

async function userExists(email: string) {
  const r = await sql`select 1 from "user" where email = ${email}`;
  return r.length > 0;
}

async function ctx(browser: Browser, who: keyof typeof EMAILS) {
  const c = await browser.newContext();
  const p = await c.newPage();
  await signIn(p, who);
  return { c, p };
}

test("unauthenticated admin routes redirect to login", async ({ page }) => {
  for (const path of ["/admin", "/admin/posts", "/admin/settings"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/admin\/login/);
  }
  const res = await page.request.get("/admin/audit/export");
  expect([302, 303, 307, 401, 403]).toContain(res.status());
});

test("public sign-up endpoint is closed", async ({ request }) => {
  const res = await request.post("/api/auth/sign-up/email", { data: { email: EMAILS.writer, password: "x".repeat(16), name: "x" } });
  expect(res.status()).toBe(403);
});

test("admin account with two-step sign-in", async ({ page }) => {
  const state = loadState();
  if (!(await userExists(EMAILS.admin))) {
    const n = await sql`select count(*)::int as n from "user"`;
    test.skip(n[0].n > 0, "beta already has a first admin; create e2e-admin by invite");
    await setupAccount(page, "admin");
  }
  await signIn(page, "admin");
  if (!state.totp?.admin) {
    await page.goto("/admin/security");
    await page.getByLabel("Password").fill(PASSWORD);
    await page.getByRole("button", { name: "Start setup" }).click();
    const secret = (await page.locator("code.secret").textContent())!.trim();
    await page.getByLabel("6 digit code").fill(totp(secret));
    saveState({ ...state, totp: { ...(state.totp || {}), admin: secret } });
    await page.getByRole("button", { name: "Turn on two-step sign-in" }).click();
    await expect.poll(async () => (await sql`select two_factor_enabled from "user" where email = ${EMAILS.admin}`)[0].two_factor_enabled, { timeout: 20000 }).toBe(true);
  }
});

test("admin invites a writer and a reviewer", async ({ browser }) => {
  const { c, p } = await ctx(browser, "admin");
  for (const [who, role] of [["writer", "writer"], ["reviewer", "reviewer"]] as const) {
    if (await userExists(EMAILS[who])) continue;
    await p.goto("/admin/settings");
    const form = p.locator("form", { has: p.getByRole("button", { name: "Invite" }) });
    await form.getByLabel("Email").fill(EMAILS[who]);
    await form.locator('select[name="role"]').selectOption(role);
    await form.getByRole("button", { name: "Invite" }).click();
    await expect(p.getByText(EMAILS[who]).first()).toBeVisible();
    const g = await browser.newContext();
    await setupAccount(await g.newPage(), who, true);
    await g.close();
  }
  await c.close();
});

test("writer drafts and submits, but cannot publish", async ({ browser }) => {
  await sql`insert into media (r2_key, url, alt, width, height, consent_confirmed) values (${"e2e/" + stamp}, '/og-default.jpg', ${"A calm, sunlit dental chair " + stamp}, 1200, 630, true) on conflict do nothing`;
  const { c, p } = await ctx(browser, "writer");
  await p.goto("/admin/posts/new");
  await p.locator("#ed-eyebrow").fill("Everyday care");
  await p.locator("#ed-title").fill(`A calm teeth cleaning guide ${stamp}`);
  await p.getByLabel("Slug").fill(slug);
  await p.locator("#ed-deck").fill("What happens at a calm teeth cleaning, step by step.");
  await pasteHtml(p, `<p>A calm teeth cleaning is simple. ${words(40)}</p><h2>Why a calm teeth cleaning helps</h2><p>${words(300)}</p><p>Read <a href="/blogs/sensitive-teeth">sensitive teeth</a>, <a href="/blogs/does-a-root-canal-hurt">root canals</a> and <a href="/blogs/nervous-about-the-dentist">nerves</a>. Source: <a href="https://www.nhs.uk/live-well/healthy-teeth-and-gums/">NHS</a>.</p>`);
  await p.getByRole("tab", { name: /SEO/ }).click();
  await p.getByLabel("Focus keyword").fill("calm teeth cleaning");
  await p.getByLabel("SEO title").fill("A calm teeth cleaning guide: what happens, step by step");
  await p.getByLabel("Meta description").fill("What happens at a calm teeth cleaning in Hyderabad, how long it takes, how it feels, and simple ways to keep your teeth clean and healthy at home after.");
  await p.getByRole("tab", { name: "Details" }).click();
  await p.getByLabel("Category").selectOption({ label: "Everyday care" });
  await p.getByLabel("Author").selectOption({ index: 1 });
  await p.getByLabel("Medical reviewer").selectOption({ index: 2 });
  await p.getByLabel("Choose from media library").selectOption({ label: new RegExp(stamp) as unknown as string }).catch(async () => {
    const opt = await p.getByLabel("Choose from media library").locator("option", { hasText: stamp }).getAttribute("value");
    await p.getByLabel("Choose from media library").selectOption(opt!);
  });
  await p.getByLabel("Cover alt text").fill("A calm, sunlit dental chair");
  await p.getByRole("button", { name: "Save", exact: true }).click();
  await expect(p.locator(".save-state")).toContainText(/saved/i, { timeout: 20000 });
  await expect(p.getByRole("button", { name: "Publish now" })).toHaveCount(0);
  await p.getByRole("button", { name: "Send to review" }).click();
  await expect(p.locator(".badge")).toContainText(/review/i, { timeout: 20000 });
  await c.close();
});

test("reviewer approves but cannot delete", async ({ browser }) => {
  const { c, p } = await ctx(browser, "reviewer");
  await p.goto("/admin/review");
  const card = p.locator("article, section, li").filter({ hasText: stamp }).first();
  for (const box of await card.locator('input[type="checkbox"]').all()) await box.check();
  await card.locator('select[name="reviewerId"]').selectOption({ index: 1 });
  await card.getByRole("button", { name: "Approve" }).click();
  await expect(p.getByText(/approved/i).first()).toBeVisible({ timeout: 20000 });
  const [row] = await sql`select id, status from posts where slug = ${slug}`;
  expect(row.status).toBe("approved");
  await p.goto(`/admin/posts/${row.id}`);
  const denied = p.getByRole("heading", { name: /cannot open this post/i });
  if (!(await denied.isVisible())) {
    await p.getByRole("tab", { name: "Details" }).click();
    await expect(p.getByRole("button", { name: "Delete" })).toHaveCount(0);
  }
  await c.close();
});

test("admin publishes; post is live and in the sitemap; slug change 301s; unpublish removes it", async ({ browser, request }) => {
  const { c, p } = await ctx(browser, "admin");
  const [row] = await sql`select id from posts where slug = ${slug}`;
  await p.goto(`/admin/posts/${row.id}`);
  p.on("dialog", (d) => d.accept());
  await p.getByRole("button", { name: "Publish now" }).click();
  await expect(p.locator(".badge")).toContainText(/live|published/i, { timeout: 20000 });
  await expect.poll(async () => (await request.get(`/blogs/${slug}`)).status(), { timeout: 60000 }).toBe(200);
  await expect.poll(async () => (await (await request.get("/sitemap.xml")).text()).includes(`/blogs/${slug}<`), { timeout: 60000 }).toBe(true);

  await p.getByLabel("Slug").fill(slug2);
  await p.getByRole("button", { name: "Save", exact: true }).click();
  await expect(p.locator(".save-state")).toContainText(/saved/i, { timeout: 20000 });
  await expect.poll(async () => {
    const r = await request.get(`/blogs/${slug}`, { maxRedirects: 0 });
    return `${r.status()} ${r.headers()["location"] || ""}`;
  }, { timeout: 60000 }).toMatch(new RegExp(`^30[18] .*${slug2}`));
  await expect.poll(async () => (await request.get(`/blogs/${slug2}`)).status(), { timeout: 60000 }).toBe(200);

  await p.getByRole("tab", { name: "Details" }).click();
  await p.getByRole("button", { name: "Unpublish" }).click();
  await expect.poll(async () => (await request.get(`/blogs/${slug2}`)).status(), { timeout: 60000 }).toBe(404);
  await expect.poll(async () => (await (await request.get("/sitemap.xml")).text()).includes(slug2), { timeout: 60000 }).toBe(false);

  await p.getByRole("button", { name: "Delete" }).click();
  await expect(p).toHaveURL(/\/admin\/posts$/, { timeout: 20000 });
  await sql`delete from media where r2_key = ${"e2e/" + stamp}`;
  await sql`delete from redirects where from_path like ${"/blogs/e2e-calm-cleaning-%"}`;
  await c.close();
});

test("scheduled post publishes via cron", async ({ request }) => {
  test.skip(!process.env.CRON_SECRET, "needs CRON_SECRET");
  const [a] = await sql`select id from authors order by id limit 1`;
  const [b] = await sql`select id from authors order by id desc limit 1`;
  const [cat] = await sql`select id from categories limit 1`;
  const s = `e2e-scheduled-${stamp}`;
  const body = `<p>A calm scheduled check. ${words(40)}</p><h2>Why a calm scheduled check</h2><p>${words(320)}</p><p><a href="/blogs/a">a</a> <a href="/blogs/b">b</a> <a href="/blogs/c">c</a> <a href="https://www.nhs.uk/">NHS</a></p>`;
  await sql`insert into posts (title, slug, body_html, status, scheduled_for, author_id, reviewer_id, category_id, seo_title, meta_description, focus_keyword, cover_image, cover_alt, reviewed_at)
    values (${"Scheduled " + stamp}, ${s}, ${body}, 'scheduled', now() - interval '1 minute', ${a.id}, ${b.id}, ${cat.id},
      'A calm scheduled check: what happens, step by step today', ${"What happens at a calm scheduled check in Hyderabad, how long it takes, how it feels, and simple ways to keep your teeth clean and healthy at home after."},
      'calm scheduled check', '/og-default.jpg', 'A dental chair', now())`;
  const res = await request.get("/api/cron/publish", { headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } });
  expect(res.status()).toBe(200);
  const unauth = await request.get("/api/cron/publish");
  expect(unauth.status()).toBe(401);
  const [row] = await sql`select status from posts where slug = ${s}`;
  expect(row.status).toBe("published");
  await expect.poll(async () => (await request.get(`/blogs/${s}`)).status(), { timeout: 60000 }).toBe(200);
  await sql`delete from posts where slug = ${s}`;
});
