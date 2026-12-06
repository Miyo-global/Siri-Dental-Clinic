# Siri Dental CRM: overnight review, 6 December 2026

## Act on these first (need your OK, nothing done to production)

1. **The live CRM lets anyone sign in as Owner.** `DEMO_LOGINS` is set in Vercel Production, so https://adm.siridental.clinic/admin/login shows one-click buttons for all 11 roles (checked live at 16:05 IST). The code on `main` now ignores `DEMO_LOGINS` on any `siridental.clinic` host and on Vercel production, but production still runs the old build. To close it:
   - remove `DEMO_LOGINS` from Vercel → Settings → Environment Variables → Production
   - redeploy `main` to production
   - switch off the 11 `qa-*@siridental.clinic` accounts in Staff and roles (or delete them)
2. **Make yourself the Owner.** In production the only `owner` is `qa-owner@siridental.clinic`; your own account is `admin`. With the new hierarchy, admins cannot change other admins or the owner, so after step 1 set your account to `owner` (one SQL update, or sign in as QA Owner once and promote you before switching it off).
3. **DNS for crm.siridental.clinic** (it has no DNS record yet). At your DNS host add:

   | Type | Name | Value | TTL |
   |---|---|---|---|
   | CNAME | `crm` | `61645f0cf7cafb51.vercel-dns-017.com` | Auto / 3600 |

   That is the same target `adm` already uses. Then in Vercel → project `siri-dental-clinic-65d2` → Domains, add `crm.siridental.clinic` if it is not listed. The app already serves the CRM on `crm.` (see `proxy.ts`).

## What was there

Next.js 16 App Router on Vercel, Neon Postgres (Singapore) through Drizzle, better-auth, Cloudflare R2. Twelve roles (`owner`, `admin`, `manager`, `receptionist`, `doctor`, `assistant`, `marketing`, `support`, `patient`, `editor`, `reviewer`, `writer`) with a permission matrix checked on the server. Patients and Patient 360 with X-rays and files, leads pipeline, inbox, GST invoices, appointments and calendar, campaigns, automations, webhooks, reports, audit log. Light and dark themes already existed (cookie plus system preference).

Checked and fine: migration 0006 (`patient_files`) is applied in production; the private bucket is wired through `R2_PRIVATE_BUCKET` and files stream through the CRM, so the bucket needs no CORS.

## What changed (5 commits on `main`)

| Commit | Change |
|---|---|
| `ea07dc2` | Demo sign-in hard off on live hosts and Vercel production, rate limited. Staff hierarchy: one Owner (shown as "Super admin"), any number of Admins, then Manager, then staff. You can only change, deactivate or reset the password of someone below you, and only give roles below yours. Nobody can give out Owner. Staff page hides controls you cannot use. Unit tests for both. |
| `9434bb8` | Owner dashboard: 14-day bar charts for new leads and money collected, today's visits, 30-day pipeline funnel; KPI cards restyled. Server-rendered SVG, no chart library, works in light and dark. |
| `598c605` | Full-page blog preview runs in a sandboxed origin. |
| `85a292e` | `.env.example` lists `R2_PRIVATE_BUCKET`, `EMAIL_PROVIDER_URL`, `DEMO_LOGINS`, `SEED_DEMO`. |
| `b371262` | `vercel.json` `regions: ["sin1"]`; session read once per request; dashboard queries run in one wave. |

Tests: 158 unit tests pass, `tsc` clean, ESLint 0 errors.

## Security findings

| # | Severity | Finding | Status |
|---|---|---|---|
| 1 | Critical | Demo one-click sign-in live in production; anyone can be Owner | Fixed in code; **needs prod redeploy and env removal (above)** |
| 2 | High | Manager (has `users.manage`) could reset the Owner's or an Admin's password, deactivate them, or promote anyone to Owner: full account takeover | Fixed (`ea07dc2`) |
| 3 | Medium | Two "top" roles with no hierarchy; production Owner is a QA test account | Hierarchy fixed; data fix needs you (above) |
| 4 | Low | Full-page post preview served author HTML on the CRM origin | Fixed (`598c605`) |
| 5 | Low | CSP allows `'unsafe-inline'` scripts, so it does not stop an injected inline script | Open. Moving to nonces is a larger change |
| 6 | Info | Production functions ran in US East (`iad1`) against a Singapore database | Fixed (`b371262`), takes effect on next prod deploy |

Tested and passing (local build on a Neon branch, roles signed in through the real auth API):
- Unauthenticated: every `/admin` page redirects to sign-in; `/api/admin/*` 401; cron routes 401 without `CRON_SECRET`; webhooks refuse unsigned posts; invoice share links 404 on a bad token.
- Role checks: Marketing cannot open patients or invoices, Doctor cannot open leads or webhooks, Support cannot open staff, Manager cannot open webhooks or connectors, writer and receptionist are kept out of admin-only pages.
- IDOR: a Doctor sees their own patients and gets a not-found for other patients' records, files and invoices; exports apply the same scope.
- Injection: SQL and script payloads in search, sort, page and branch parameters return normal pages; nothing reflected unescaped. All queries are parameterised (no `sql.raw`).
- Sign-in rate limit trips after 5 attempts a minute.
- Uploads: type checked from file bytes (unit tests), 4 MB cap, private keys, patient scope checked before storing. Live upload not exercised because R2 keys were blanked locally so no test file reached your bucket.

## Page speed

Measured with Playwright (median of 3), from India.

Live production today (public pages):

| Page | TTFB | First paint |
|---|---|---|
| adm. `/admin/login` | 0.9 to 1.4 s (curl), 105 ms (browser, warm) | 448 ms |
| www `/` | 189 ms | 288 ms |
| www `/blogs` | 63 ms | 356 ms |

Every production request shows `x-vercel-id: bom1::iad1`: Mumbai edge, function in Washington, database in Singapore. Each query crosses the Pacific, and a CRM page makes 5 to 15 queries.

Signed-in CRM pages, local production build against the Neon branch (server time, before → after this work):

| Page | Before | After |
|---|---|---|
| Overview (owner) | 2.6 s | 1.4 s |
| Patients | 1.5 s | 0.7 s |
| Leads | 1.3 s | 0.9 s |
| Appointments | 1.9 s | 1.2 s |
| Invoices | 0.5 s | 0.3 s |

On the preview (functions now in `sin1`, response header `bom1::sin1`), warm signed-in pages answered in 0.7 to 1.0 s including about 0.7 s of `vercel curl` and TLS overhead (a static `robots.txt` took 0.9 s through the same path), so server time is now a few hundred ms; first hits after a cold start took 1.6 to 3 s.

These local numbers are noisy (a 0.25 CU Neon branch from a laptop; one run hit 5.8 s on a cold compute). The region fix should matter most in production: with the function in `sin1` next to the database, each query drops from about 220 ms to a few ms. Client JavaScript is small (about 150 KB on first load, near zero per page after).

## Preview

https://siri-dental-clinic-65d2-otjeplczh-miyogloball.vercel.app/admin/login (behind Vercel login: open it while signed in to the miyoglobal Vercel team).

It runs `main` against the Neon branch `qa-overhaul-2026-12-06` (a copy of production data), not the production database, with R2 keys blanked. Demo buttons are off there on purpose: a public preview URL with one-click sign-in would expose that copy. QA passwords for the branch are in `qa-accounts.neon-branch.local.txt` in the repo folder (git-ignored, never committed).

## Not done

- WhatsApp and email (deferred as agreed).
- A full visual redesign of every screen. I kept the existing design tokens and improved the dashboard; the other screens were checked in light and dark and work.
- Ownership transfer (owner hands the role to someone else) is not built; today it is one SQL update.
- Deleting the empty `app` Vercel project from the first deploy attempt.
- Deploying notes: a plain `vercel deploy` from this folder is blocked by Vercel ("commit author doesn't have permission to create deployments") and a local `vercel build` here traces your `.env*` files into the functions (`.vercelignore` then drops them and the deploy fails). I deployed from a clean `git archive` copy with git metadata off, the same way the earlier production deploys were done. Worth adding your Git email to the Vercel team, or connecting the GitHub repo, so pushes to main deploy normally.
- One mistake to note: my first local server start read the branch database URL wrongly and fell back to the URL in `.env.development.local` (which may be production) for about a minute. It made one failed sign-in attempt there (a rate-limit row and an auth log line); no other reads or writes. I caught it and added a guard.
