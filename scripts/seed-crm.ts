// Seeds the CRM catalogue. Idempotent: each table is filled only when it is empty.
// Run: npx tsx --env-file=.env.development.local scripts/seed-crm.ts
// Demo patients too: SEED_DEMO=1 npx tsx --env-file=.env.development.local scripts/seed-crm.ts
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { sql } from "drizzle-orm";
import * as schema from "../lib/db/schema";
import { slugify } from "../lib/slug";
import { patientCode } from "../lib/crm/patient-utils";
import { BRANCHES } from "../lib/crm/branches-data";

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set");
const db = drizzle(neon(process.env.DATABASE_URL), { schema });
const { treatments, doctors, patients, branches } = schema;

// Prices are ESTIMATES in rupees for a Hyderabad clinic, per tooth or per course where it applies.
// The clinic must review them in Clinic setup before use.
// GST: clinical dental services are GST exempt (healthcare services), so 0.
// Purely cosmetic work (whitening, smile design) may attract 18%. Set to 18 here; the clinic's CA must confirm.
const CATALOGUE: [category: string, name: string, rupees: number, gst?: number][] = [
  ["General", "Check-up and consultation", 300],
  ["General", "Scaling and polishing (oral prophylaxis)", 1200],
  ["General", "Tooth-coloured filling (composite)", 1500],
  ["General", "Silver filling (amalgam)", 800],
  ["Endodontics", "Root canal treatment", 6000],
  ["Endodontics", "Pulpectomy (milk tooth)", 3000],
  ["Prosthodontics", "Crown (PFM)", 6000],
  ["Prosthodontics", "Crown (zirconia)", 12000],
  ["Prosthodontics", "Bridge (per unit)", 6500],
  ["Prosthodontics", "Complete dentures (set)", 25000],
  ["Prosthodontics", "Partial denture", 8000],
  ["Prosthodontics", "Dental implant", 30000],
  ["Oral surgery", "Simple extraction", 1000],
  ["Oral surgery", "Wisdom tooth surgery", 6000],
  ["Oral surgery", "Maxillofacial surgery (consultation)", 1000],
  ["Oral surgery", "Orthodontic surgery (consultation)", 1000],
  ["Oral surgery", "Frenectomy", 5000],
  ["Orthodontics", "Metal braces (full course)", 35000],
  ["Orthodontics", "Ceramic braces (full course)", 50000],
  ["Orthodontics", "Lingual braces (full course)", 150000],
  ["Orthodontics", "Clear aligners (full course)", 120000],
  ["Orthodontics", "Myofunctional appliance", 15000],
  ["Orthodontics", "Habit breaking appliance", 6000],
  ["Pediatric", "Early childhood dental screening", 300],
  ["Pediatric", "Pit and fissure sealants (per tooth)", 800],
  ["Pediatric", "Fluoride application", 1000],
  ["Periodontics", "Flap surgery (per quadrant)", 8000],
  ["Periodontics", "Gingivectomy (per quadrant)", 4000],
  ["Cosmetic", "Teeth whitening (in-clinic)", 10000, 18],
  ["Cosmetic", "Smile design", 50000, 18],
  ["Diagnostics", "Dental X-ray (IOPA)", 200],
  ["Diagnostics", "Dental X-ray (OPG)", 600],
];

const DOCTORS = [
  { name: "Dr. Siri (to confirm)", specialty: "General dentist" },
  { name: "Orthodontist (to confirm)", specialty: "Orthodontist" },
  { name: "Oral surgeon (to confirm)", specialty: "Oral and maxillofacial surgeon" },
];

const count = async (t: typeof treatments | typeof doctors) => (await db.select({ n: sql<number>`count(*)::int` }).from(t))[0].n;

async function main() {
  await db.insert(branches).values(BRANCHES.map((b, i) => ({ ...b, slug: slugify(b.name), sort: (i + 1) * 10 }))).onConflictDoNothing();
  console.log(`branches: ensured ${BRANCHES.length}`);
  if ((await count(treatments)) === 0) {
    await db.insert(treatments).values(CATALOGUE.map(([category, name, rs, gst = 0], i) => ({
      name, category, slug: slugify(name), pricePaise: rs * 100, gstRate: gst, sort: (i + 1) * 10,
    })));
    console.log(`treatments: inserted ${CATALOGUE.length}`);
  } else console.log("treatments: not empty, skipped");

  if ((await count(doctors)) === 0) {
    await db.insert(doctors).values(DOCTORS.map((d) => ({ ...d, slug: slugify(d.name), nameConfirmed: false })));
    console.log(`doctors: inserted ${DOCTORS.length}`);
  } else console.log("doctors: not empty, skipped");

  if (process.env.SEED_DEMO === "1") {
    const [{ demo }] = await db.select({ demo: sql<number>`count(*)::int` }).from(patients).where(sql`${patients.tags} @> '["demo"]'::jsonb`);
    if (demo > 0) return console.log("demo patients: already present, skipped");
    const [{ max }] = await db.select({ max: sql<number>`coalesce(max(${patients.id}), 0)::int` }).from(patients);
    const [doc] = await db.select({ id: doctors.id }).from(doctors).limit(1);
    // Fictional people. Phone numbers use the 90000 0000x range, not real subscribers as far as we know.
    const DEMO = [
      { name: "Lakshmi Reddy", gender: "female", dob: "1986-03-14", allergies: "Penicillin", source: "google_business", tags: ["demo"] },
      { name: "Arjun Rao", gender: "male", dob: "1992-11-02", source: "instagram", tags: ["demo", "ortho"] },
      { name: "Priya Sharma", gender: "female", dob: "2001-07-21", source: "website", tags: ["demo"] },
      { name: "Venkatesh Goud", gender: "male", dob: "1964-01-09", medicalNotes: "Type 2 diabetes, on metformin", source: "walk_in", tags: ["demo"] },
      { name: "Fatima Begum", gender: "female", dob: "1978-05-30", source: "referral_patient", referredBy: "Lakshmi Reddy", tags: ["demo"] },
      { name: "Rohan Kumar", gender: "male", dob: "2015-09-12", source: "practo", tags: ["demo", "pediatric"] },
      { name: "Sneha Patel", gender: "female", dob: "1995-12-04", source: "whatsapp", tags: ["demo", "cosmetic"] },
      { name: "Mohammed Irfan", gender: "male", dob: "1989-08-17", medicalNotes: "On blood thinners", source: "phone", tags: ["demo"] },
    ];
    await db.insert(patients).values(DEMO.map((p, i) => ({
      ...p, code: patientCode(max + i + 1), phone: `+9190000000${String(i + 1).padStart(2, "0")}`,
      doctorId: doc?.id ?? null, whatsappConsent: i % 2 === 0,
    })));
    console.log(`demo patients: inserted ${DEMO.length}`);
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
