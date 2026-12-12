import { requireStaff } from "@/lib/admin/guard";
import { PageHead } from "../../_components/ui";

export const metadata = { title: "Help", robots: { index: false, follow: false } };

const TOPICS: [string, string[]][] = [
  ["Getting around", ["Press ⌘K (Ctrl K on Windows) anywhere to jump to a page, find a patient or start a new record.", "Your menu only shows what your role can use. Ask a manager if something is missing.", "Switch light and dark mode from the moon button at the top."]],
  ["Front desk", ["Today's queue: Appointments, Today. Check patients in, seat them, finish the visit.", "Schedule board shows every chair for the day. Drag a visit to another chair or time.", "Recalls lists patients due back. Tick several and mark them contacted in one go."]],
  ["Doctors", ["Open a patient, then Dental chart. Tap teeth, pick a finding and save. Switch to Child for milk teeth.", "Treatment plan items can be grouped into phases. Print the Estimate for the patient.", "Prescriptions print on the clinic letterhead with your registration number."]],
  ["Billing", ["Invoices split GST into CGST and SGST and show the HSN/SAC code from Services.", "Payments ledger shows every payment and refund with totals by method for cash-up."]],
  ["Privacy", ["Every change is written to the audit log with who made it and when.", "Use only test names starting with QA- when trying things out.", "Never share screenshots that show patient phone numbers or notes."]],
];

export default async function HelpPage() {
  await requireStaff();
  return (
    <>
      <PageHead eyebrow="Help" title="How to use the CRM" sub="Short answers for each part of the day. For anything else, ask your manager." />
      {TOPICS.map(([h, items], k) => (
        <section key={h} className="card stack" aria-labelledby={`hp-${k}`}>
          <h2 id={`hp-${k}`}>{h}</h2>
          <ul className="stack">{items.map((x) => <li key={x}>{x}</li>)}</ul>
        </section>
      ))}
    </>
  );
}
