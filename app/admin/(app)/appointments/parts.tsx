import Link from "next/link";
import { ActionForm } from "../../_components/ActionForm";
import { Pill } from "../../_components/ui";
import { moveAppointment } from "../../_actions/appointments";
import { apptStatus, istParts, isUndo, MOVE_LABEL, nextStatuses, time12, UNDO_LABEL, type ApptStatus } from "@/lib/crm/appointments";
import css from "./calendar.module.css";

export function ApptPill({ status }: { status: string }) {
  const s = apptStatus(status);
  return <Pill tone={s.tone} icon={s.icon}>{s.label}</Pill>;
}

export const timeOf = (d: Date) => time12(istParts(d).time);

const SUCCESS: Partial<Record<ApptStatus, string>> = {
  booked: "Visit confirmed.", arrived: "Checked in.", in_chair: "Seated.", completed: "Visit finished.", no_show: "Marked as no-show.",
};

/**
 * One-click next steps for a visit. Cancelling needs a reason, so it links to the visit page instead.
 * `now` hides steps that cannot work yet (check in before the day, no-show before the time).
 * Undo steps show only where `undo` is set (the visit page), so queue cards stay one click forward.
 */
export function MoveButtons({ id, status, startsAt, today, now = new Date(), withCancel = true, undo = false, walkIn = false, skip = [] }: {
  id: number; status: ApptStatus; startsAt: Date; today: string; now?: Date; withCancel?: boolean; undo?: boolean; walkIn?: boolean; skip?: ApptStatus[];
}) {
  const day = istParts(startsAt).day;
  const steps = nextStatuses(status).filter((to) =>
    to !== "cancelled" && !skip.includes(to) && !(to === "arrived" && status === "booked" && day !== today) && !(to === "no_show" && startsAt > now)
    && (!isUndo(status, to) || (undo && day === today && !(walkIn && to === "booked"))));
  return (
    <div className={css.actions}>
      {steps.map((to, i) => (
        <ActionForm key={to} action={moveAppointment} success={isUndo(status, to) ? "Step undone." : SUCCESS[to]} label={`${MOVE_LABEL[to]} visit ${id}`}>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="to" value={to} />
          <button className={`btn sm${isUndo(status, to) ? " ghost" : i === 0 ? " primary" : ""}`}>{isUndo(status, to) ? UNDO_LABEL[to] : MOVE_LABEL[to]}</button>
        </ActionForm>
      ))}
      {status === "no_show" && <Link className="btn sm" href={`/admin/appointments/${id}#move`}>Rebook…</Link>}
      {withCancel && nextStatuses(status).includes("cancelled") && <Link className="btn sm ghost" href={`/admin/appointments/${id}#cancel`}>Cancel…</Link>}
    </div>
  );
}
