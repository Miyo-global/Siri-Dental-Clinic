import { requireStaff } from "@/lib/admin/guard";
import { can } from "@/lib/permissions";
import { SOON } from "@/lib/coming-soon";
import { Denied, PageHead } from "../../_components/ui";
import { SoonButton } from "../../_components/Soon";

export const metadata = { title: "Appointments", robots: { index: false, follow: false } };

export default async function Appointments() {
  const s = await requireStaff();
  if (!can(s.role, "crm.view")) return <Denied what="appointments" />;
  return (
    <>
      <PageHead eyebrow="Clinic" title="Appointments" sub="Coming soon." actions={<SoonButton what="appointments" className="btn primary">New appointment</SoonButton>} />
      <section className="card soon-card stack">
        <h2>Online booking and the calendar are not live yet</h2>
        <p className="sub">{SOON.appointments} Until then, booking requests from the website arrive as leads with the source &quot;Booking widget&quot;, so nobody is missed.</p>
        <p className="sub">Plan: doctor calendars, chair slots, reminders on WhatsApp, and no-show tracking.</p>
      </section>
    </>
  );
}
