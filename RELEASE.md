# Release: Siri Dental clinic CRM and public site

## URLs

- Public site: https://www.siridental.clinic
- CRM and blog studio: https://adm.siridental.clinic (sign in at `/admin/login`)
- Vercel project: `siri-dental-clinic-65d2`, production deploys from `main`.

## What is live

**CRM (adm.siridental.clinic)**
- Roles: Owner, Receptionist, Doctor, Marketing (the blog roles Writer, Reviewer, Editor and Admin are unchanged; Admin has every Owner power). Matrix in PLAN.md section 3.
- Overview: new leads today, open pipeline, active patients, unpaid balance, leads by source, recent activity.
- Patients: directory with search and filters, CSV and XLSX export, Patient 360 (alerts, treatment plan, clinical notes visible to clinicians only, invoices, messages, linked leads, timeline, tooth chart).
- Leads: board and table, every source in the brief (website forms and booking widget with UTM, chatbot, WhatsApp, voice agent and phone, Google Business Profile, Google search, Instagram, Facebook, YouTube, Practo, Justdial, other listings, patient and doctor referrals, walk-ins, campaigns and camps). Repeat enquiries merge into the open lead. Convert to patient.
- Inbox: one thread per lead or patient across WhatsApp, SMS, email and notes.
- Invoices: line items, discount, GST, Indian financial-year numbering (`SD/2026-27/0001`), payments, void. Download as PDF, PNG, JPG, DOCX; print; share (Web Share with the PDF, WhatsApp link, copy link). Lists export as CSV and XLSX.
- Automations: trigger, conditions, ordered actions, dry-run tester, templates, run log.
- Webhooks: signed outgoing endpoints with retries and a delivery log; incoming endpoints for WhatsApp, Meta lead ads, Razorpay, ElevenLabs and a generic signed feed.
- Connectors page, Reports, Clinic setup (doctors, treatment catalogue, invoice details), Audit log.
- Light and dark mode (follows the device until a person picks one).

**Public site (www.siridental.clinic)**
- New `/treatments` and `/contact` pages, a scripted chat assistant (says plainly a person will reply), first-touch UTM capture on every form. The blog is unchanged.

## What says "Coming soon" on purpose

- Online booking: every Book button and the home booking form show "Online booking is coming soon" and still save the request as a lead (source "Booking widget").
- Appointments and calendar in the CRM.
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

Passwords are not in the repo. They are in `qa-accounts.local.txt` on the machine that created them (git-ignored); move them to the team password manager. To reset them, run `scripts/seed-qa.ts`. These four emails must be in the `ADMIN_ALLOWED_EMAILS` Vercel variable to sign in.

## To confirm with the clinic

- **Doctor names and spellings.** None were in the brief or on the site. Three placeholders exist: "Dr. Siri (to confirm)", "Orthodontist (to confirm)", "Oral surgeon (to confirm)". Edit them in Clinic setup and tick "name spelling confirmed".
- Clinic address, phone, WhatsApp number, GSTIN and hours (placeholders in `lib/site.ts` and Clinic setup).
- Treatment prices are estimates. GST is 0% for clinical work and 18% for whitening and smile design: the clinic's CA should confirm.
- The original brief arrived cut off at the start; PLAN.md lists what was assumed.

## Database

Migration `drizzle/0003_crm.sql` is applied to both Neon branches (`main` for production, `beta`). It only adds tables and enum values. The treatment catalogue and placeholder doctors are seeded on `main`.
