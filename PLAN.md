# Siri Dental: CRM and public site plan

The original brief arrived cut off at the start. This plan fills the gaps from the existing repo, the live site and the Stitch export ("Lumina Clinical Editorial"). Every assumption is marked **Assumed** and repeated in RELEASE.md.

## 1. Architecture

One Next.js 16 App Router app (this repo), one Neon Postgres database (Drizzle ORM), deployed on Vercel.

| Surface | Host | Path in app | Who |
|---|---|---|---|
| Public site | www.siridental.clinic | `app/(site)` | Patients, search engines |
| CRM + blog studio | adm.siridental.clinic | `app/admin` (host rewrite in `proxy.ts`) | Staff only |
| Webhooks | any host | `app/api/webhooks/[provider]` | Vendors (signed) |
| Lead intake | any host | `app/api/leads` | Site forms, chatbot, partners (signed) |

- Auth: better-auth, email or mobile plus password, forgot password, idle lock. No two-factor (out of scope). Staff allow: an active account in the `user` table or a pending invite; `ADMIN_ALLOWED_EMAILS` is an extra allow. No public sign-up.
- Roles: `owner`, `receptionist`, `doctor`, `marketing` are new. The blog roles (`writer`, `reviewer`, `editor`, `admin`) stay, and `admin` keeps every power `owner` has.
- Money is stored as integer paise. Times are stored UTC and shown in IST.
- Vendor credentials come only from env vars. A connector without its env vars shows "Not connected" and any action that needs it logs `skipped` and toasts "Coming soon".
- No new paid vendor. Libraries are free and open source: `pdf-lib`, `docx`, `exceljs`. PNG and JPG come from Next's built-in `ImageResponse` and the `sharp` that Next already ships.

## 2. Screens (CRM, on adm.)

Design base: Stitch export (teal `#0d9488`, Plus Jakarta Sans, 8px grid, 4 to 12px radii). Rebranded to Siri Dental. Light and dark themes share one token set.

1. Overview: today's numbers (new leads, open leads, patients, unpaid invoices), lead source split, recent activity.
2. Patients: directory with search, doctor and status filters, CSV and XLSX export.
3. Patient 360: profile, alerts (allergies, medical notes), treatment plan items, clinical notes, invoices, messages, timeline.
4. Leads: pipeline board by stage plus a table view, source and UTM, assign, convert to patient.
5. Inbox: one thread per lead or patient across channels. Outgoing WhatsApp, SMS and email send only when the connector is set; otherwise the note is saved and the toast says "Coming soon".
6. Invoices: list, editor (line items, discount, GST), detail with Print, Share, and download as PDF, PNG, JPG, DOCX. List export CSV, XLSX.
7. Automations: builder (trigger, conditions, actions), run log.
8. Webhooks: outgoing endpoints (URL, events, signing secret), delivery log, test send. Incoming endpoint list with their URLs.
9. Connectors: WhatsApp, Meta (Instagram, Facebook lead ads), Razorpay, ElevenLabs voice agent, Email (SMTP), Google Business Profile, Practo, Justdial. Status from env.
10. Reports: leads by source, stage funnel, revenue by month, invoices by status.
11. Settings: users and roles, doctors, treatment catalogue, clinic details.
12. Audit log (existing, extended to CRM actions).
13. Appointments and calendar: "Coming soon" (intentional).

## 3. Permissions

| Action | Owner/Admin | Receptionist | Doctor | Marketing |
|---|---|---|---|---|
| patients.view | yes | yes | yes | no |
| patients.edit | yes | yes | yes | no |
| patients.clinical (notes, plans) | yes | no | yes | no |
| leads.view / leads.edit | yes | yes | no | yes |
| inbox.use | yes | yes | no | yes |
| invoices.view | yes | yes | yes | no |
| invoices.edit | yes | yes | no | no |
| invoices.void | yes | no | no | no |
| reports.view | yes | no | no | yes |
| automations.manage | yes | no | no | yes |
| webhooks.manage / connectors.manage | yes | no | no | no |
| crm.settings / users.manage / audit.view | yes | no | no | no |
| blog posts | full | none | none | editor level |

## 4. Data model (new tables)

- `doctors`: name, slug, specialty, registration no, active. **Assumed** names: placeholders until the clinic confirms spellings.
- `treatments`: catalogue (name, category, default price in paise, GST rate).
- `patients`: code `SD-00001`, name, phone (E.164), email, dob, gender, address, allergies, medical notes, doctor, source, referred by, tags, WhatsApp consent, status.
- `patient_notes`: clinical note, prescription or general note, author, teeth.
- `plan_items`: patient, treatment, tooth, doctor, status (proposed, accepted, in progress, done, cancelled), price.
- `leads`: name, phone, email, source, UTM (source, medium, campaign, term, content), service interest, message, stage (new, contacted, qualified, booked, won, lost), assigned to, patient (after conversion), lost reason, dedupe on phone.
- `messages`: lead or patient, channel, direction, body, status, external id.
- `invoices`: number `SD/2026-27/0001` (Indian FY), patient, issue and due date, status (draft, issued, partially paid, paid, void), line items (JSON), totals, notes.
- `payments`: invoice, amount, method, reference, paid at.
- `webhook_endpoints`, `webhook_deliveries`: outgoing webhooks.
- `automations`, `automation_runs`.
- Existing `audit_log` and `settings` are reused.

## 5. Webhook events (outgoing)

`lead.created`, `lead.updated`, `lead.stage_changed`, `patient.created`, `patient.updated`, `invoice.created`, `invoice.paid`, `invoice.overdue`, `payment.failed`, `message.received`, `message.sent`, `consent.updated`, `automation.run_finished`. No `appointment.*` events (booking is out of scope).

Payload: `{ id, event, created_at, data }`. Headers: `X-Siri-Event`, `X-Siri-Delivery`, `X-Siri-Timestamp`, `X-Siri-Signature: sha256=<hex HMAC of "timestamp.body">`. Receivers reject timestamps older than 5 minutes.

Incoming: `POST /api/webhooks/whatsapp` (Meta signature `X-Hub-Signature-256`), `/meta` (lead ads, same signature, plus GET verify challenge), `/razorpay` (`X-Razorpay-Signature`), `/elevenlabs` (`ElevenLabs-Signature`), `/generic` (our own signature scheme, for Zapier, Make, Practo, Justdial exports). `POST /api/leads` takes site forms (same origin, rate limited) or signed partner posts.

## 6. Invoice formats

- PDF: `pdf-lib`, A4, clinic header, GSTIN, patient, items, totals, payment status, footer.
- PNG and JPG: `ImageResponse` (PNG), `sharp` converts to JPG.
- DOCX: `docx`.
- Print: print stylesheet on the invoice page.
- Share: Web Share API with the PDF file, fallback to WhatsApp text and copy link.
- Lists: CSV (RFC 4180, formula-injection safe) and XLSX (`exceljs`) for patients, leads, invoices.

## 7. Public site

- Existing scroll home stays. Booking buttons and the booking form toast "Online booking is coming soon" and still save the request as a lead (source `website`, with UTM).
- New: `/treatments` (all services from the brief), `/contact` (lead form with UTM), floating chat widget that captures a lead (source `chatbot`).
- Blog untouched.

## 8. Commit plan

1. `docs: plan for the CRM and site`
2. `feat(db): CRM schema, roles and migration`
3. `feat(admin): design tokens, dark mode and CRM shell`
4. `feat(crm): patient directory and 360`
5. `feat(crm): leads pipeline, intake API and inbox`
6. `feat(crm): invoices and exports`
7. `feat(crm): webhook platform and connectors`
8. `feat(crm): automations builder`
9. `feat(crm): reports, settings and audit`
10. `feat(site): treatments, contact, chat and coming-soon booking`
11. `test: permissions, lead intake, invoice totals, webhook signatures, booking toast`
12. `chore: env example, QA seed and release notes`

## 9. Test plan

- Unit (vitest): permission matrix per role; lead intake validation, phone normalising, UTM parsing, dedupe key; invoice totals (discount, GST, rounding, paid and balance); webhook signature sign and verify (good, bad, stale); booking actions return the "Coming soon" message.
- Checks: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`.
- Manual on production: log in as each QA role and walk the screens.

## 10. Second PR: full Streamline OS spec

PR #3 (merged) shipped the first CRM slice before the full spec arrived. The full spec came after that merge, so the rest lands in a second PR from `feat/crm-full-spec`. One agent works it, no subagents.

- Auth: remove two-factor everywhere, mobile or email sign-in, forgot and reset password, idle lock, DB-based staff allow.
- Roles: add Manager, Assistant, Streamline OS support (access logged) and Patient (shell). Doctor sees only own patients. Receptionist sees no clinical notes. Marketing sees no clinical data. Checks run in server actions and route handlers.
- Data (`drizzle/0004_streamline.sql`): `branches` (15 from siridental.com), staff phone, branch and prefs, patient branch, guardian, insurance, consent and merge link, lead branch, campaign, next follow-up, consent and first response, invoice branch and doctor, payment kind (payment, deposit, refund), templates, campaigns, tasks, doctor leave, lead stages `consultation_booked` and `visited`, append-only audit log.
- Screens: reception day view, doctor and assistant home, calendar, walk-in, waitlist and check-in shells (Coming soon), campaigns and templates (opt-in only), staff and roles matrix, expanded settings, personal preferences, duplicate merge, canned replies and AI-assist drafts, leads dashboard.
- Webhooks: new event list, per-clinic catch hook, replay, sample payload per event, connector toggles, Practo and Justdial "awaiting vendor access".
- Automations: starter set (off), booking step disabled with a Coming soon toast.
- Public site: Locations (15 branches), Doctors (from the database, no invented people), About, Book (Coming soon), real contact details.
- QA-TEST seed data, tests, lint, typecheck, build, CLI deploy, browser check of every screen as Owner, Receptionist, Doctor and Marketing in light and dark at 1280 and 390 wide.
