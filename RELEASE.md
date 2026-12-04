# Release: Siri Dental Streamline OS (clinic CRM and public site)

## Why two pull requests

The first PR (#3, clinic CRM and public site) was merged before the full Streamline OS spec arrived. Everything in the spec that PR #3 did not cover ships in a second PR from `feat/crm-full-spec`: more roles and branch scoping, sign-in by mobile, password reset, idle lock, staff and roles, the owner, reception and clinician homes, the spec event catalogue, campaigns, Patient 360 additions, invoice UPI QR and refunds, and the Locations, Doctors, About and Book pages. Both are merged into `main`; nothing was force-pushed.

## URLs

- Public site: https://www.siridental.clinic
- CRM and blog studio: https://adm.siridental.clinic (sign in at `/admin/login`)
- Vercel project: `siri-dental-clinic-65d2`, production deploys from `main`.

## What is live

**CRM (adm.siridental.clinic)**
- Roles: Owner, Manager, Receptionist, Doctor, Assistant, Marketing, Streamline OS support and Patient, plus the blog roles Writer, Reviewer, Editor and Admin (Admin has every Owner power). The matrix is on the Staff and roles page and is enforced in the server, not only hidden in the UI.
- Branch scope: a doctor sees only their own patients; an assistant sees only their branches. Opening a patient record is written to the audit log. Every page a support user opens is audited. The audit log cannot be edited or deleted (database trigger).
- Sign in with email or a +91 mobile number. Forgot password sends a reset link by email. The session locks after 15 minutes without activity. Two-factor sign-in is out of scope and was removed.
- Staff and roles: invite by email with phone and branches, change role, set a new password, deactivate. The `ADMIN_ALLOWED_EMAILS` variable is now optional: an invite is enough.
- Overview by role: Owner sees every branch with a branch filter, conversion, median first reply and collections; Reception sees follow-ups, waiting replies, unpaid invoices and tasks; Doctors see their patients and plans.
- Patients: directory with search and filters, CSV and XLSX export, Patient 360 (consent flags, branch, guardian for minors, insurance, duplicate merge, X-ray placeholder, alerts, treatment plan, clinical notes visible to clinicians only, invoices, messages, linked leads, timeline, tooth chart).
- Leads: board and table, every source in the brief (website forms and booking widget with UTM, chatbot, WhatsApp, voice agent and phone, Google Business Profile, Google search, Instagram, Facebook, YouTube, Practo, Justdial, other listings, patient and doctor referrals, walk-ins, campaigns and camps). Repeat enquiries merge into the open lead. Convert to patient. Lead dashboard: source, stage, conversion, first-reply time and revenue by source. Follow-up date and consent per lead.
- Inbox: one thread per lead or patient across WhatsApp, SMS, email and notes. Canned replies from templates. "Suggest a reply" drafts a rule-based answer that staff must read before sending; no patient data goes to an AI service.
- Campaigns and templates: a campaign only reaches people with marketing consent and consent for that channel; everyone else is skipped and counted.
- Invoices: line items, discount, GST, Indian financial-year numbering (`SD/2026-27/0001`), payments, advance deposits, refunds, void, UPI QR for the balance (set the UPI ID in Clinic setup), share by WhatsApp or email. Download as PDF, PNG, JPG, DOCX; print; share (Web Share with the PDF, WhatsApp link, copy link). Lists export as CSV and XLSX.
- Automations: the spec event catalogue (lead, patient, invoice, payment, message, consent and automation events), five starter automations saved switched off, a step builder, a tester that can use the newest QA-TEST record, and a run log. "Book appointment" steps show Coming soon.
- A daily cron (`/api/cron/crm`, 03:30 UTC) emits `invoice.overdue` on days 1, 7, 14 and 30 and `lead.untouched`. Vercel Hobby only allows daily crons, so "untouched for 2 hours" is checked once a day until the plan changes.
- Webhooks: signed outgoing endpoints with retries and a delivery log; incoming endpoints for WhatsApp, Meta lead ads, Razorpay, ElevenLabs and a generic signed feed. Payloads carry `api_version` and the `X-Siri-Version` header. Replay any delivery. A per-clinic catch hook for Zapier and Make. Each connector can be switched off.
- Connectors page (Practo and Justdial show "Awaiting vendor access"), Reports with CSV and Excel export, Clinic setup (doctors and their website flag, doctor leave, 15 branches and hours, treatment catalogue, invoice details), Audit log, My account (theme, language, notifications, password).
- Light and dark mode (follows the device until a person picks one).

**Public site (www.siridental.clinic)**
- `/treatments`, `/contact`, `/locations` (15 branches), `/doctors` (only doctors marked for the website with a confirmed spelling), `/about` and `/book` (Coming soon, takes an enquiry), a scripted chat assistant (says plainly a person will reply), first-touch UTM capture on every form. The blog is unchanged.

## What says "Coming soon" on purpose

- Online booking: every Book button and the home booking form show "Online booking is coming soon" and still save the request as a lead (source "Booking widget").
- Appointments, calendar, check-in, walk-in and waitlist in the CRM (the screens exist; every action shows Coming soon and nothing is written).
- X-ray and photo uploads on Patient 360.
- Google Business Profile connector.
- Any WhatsApp, SMS or email send while that connector has no credentials (the message is saved and marked "not sent").

## Connectors that need vendor credentials (set in Vercel, names in `.env.example`)

| Connector | Env vars |
|---|---|
| WhatsApp Cloud API | `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_VERIFY_TOKEN`, `META_APP_SECRET` |
| Meta lead ads (Instagram, Facebook) | `META_APP_SECRET`, `META_VERIFY_TOKEN`, `META_PAGE_ACCESS_TOKEN` |
| Razorpay | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` |
| ElevenLabs voice agent | `ELEVENLABS_API_KEY`, `ELEVENLABS_WEBHOOK_SECRET` |
| Email | `EMAIL_PROVIDER_API_KEY`, `EMAIL_FROM` |
| SMS relay | `SMS_WEBHOOK_URL` |
| Practo, Justdial, Zapier, Make (signed feed) | `GENERIC_WEBHOOK_SECRET`, `LEADS_WEBHOOK_SECRET` |

Incoming URLs: `https://adm.siridental.clinic/api/webhooks/{whatsapp|meta|razorpay|elevenlabs|generic}` and `/api/leads`.

## QA-TEST accounts

| Role | Email |
|---|---|
| Owner | qa-owner@siridental.clinic |
| Receptionist | qa-receptionist@siridental.clinic |
| Doctor | qa-doctor@siridental.clinic |
| Marketing | qa-marketing@siridental.clinic |

Passwords are not in the repo. They are in `qa-accounts.local.txt` on the machine that created them (git-ignored); move them to the team password manager. To reset them, run `scripts/seed-qa.ts`, or use Staff and roles, Set password. Each QA user can also sign in with their QA mobile (+91 90000 001xx, shown on Staff and roles).

QA-TEST data on `main`: 14 patients (codes `QA-00001` to `QA-00014`), 20 leads, 6 invoices numbered `QA/2026-27/...` so the real `SD/` series is untouched, payments, messages, 4 templates, a draft campaign, tasks, doctor leave and the QA doctor "QA-TEST Dr. Kavya Reddy" linked to qa-doctor. All names start with QA-TEST and every phone number is fake.

## To confirm with the clinic

- **Doctor names and spellings.** None were in the brief or on the site. Three placeholders exist: "Dr. Siri (to confirm)", "Orthodontist (to confirm)", "Oral surgeon (to confirm)". Edit them in Clinic setup and tick "name spelling confirmed".
- Phone (+91 99667 82031), email (info@siridental.com), hours (all days 9:30 AM to 9:00 PM) and the 15 branches come from siridental.com. The site no longer says Hyderabad, as no branch is there. GSTIN and the UPI ID are still empty in Clinic setup.
- Treatment prices are estimates. GST is 0% for clinical work and 18% for whitening and smile design: the clinic's CA should confirm.
- The original brief arrived cut off at the start; PLAN.md lists what was assumed.

## Database

Migrations `drizzle/0003_crm.sql` and `drizzle/0004_streamline.sql` are applied to both Neon branches (`main` for production, `beta`). It only adds tables and enum values. The treatment catalogue and placeholder doctors are seeded on `main`.
