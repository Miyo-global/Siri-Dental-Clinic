import { getStaff } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { DURATIONS, isDay } from "@/lib/crm/appointments";
import { BookingError, staffSlots } from "@/lib/crm/booking";

export const dynamic = "force-dynamic";

/** Free start times for the booking form. Staff only; the slots list holds no patient data. */
export async function GET(req: Request) {
  const s = await getStaff();
  if (!s || !can(s.role, "appointments.view")) return Response.json({ error: "Not allowed." }, { status: 403 });
  const q = new URL(req.url).searchParams;
  const branchId = Number(q.get("branch")), doctorId = Number(q.get("doctor")) || null, day = q.get("day") || "", duration = Number(q.get("duration")) || 30;
  const excludeId = Number(q.get("exclude")) || undefined;
  if (!(branchId > 0) || !isDay(day) || !(DURATIONS as readonly number[]).includes(duration)) return Response.json({ slots: [] });
  try {
    return Response.json({ slots: await staffSlots({ branchId, doctorId, day, duration, excludeId }) }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof BookingError) return Response.json({ slots: [], error: e.message });
    throw e;
  }
}
