import { INVOICE_STATUS, type InvoiceStatus } from "@/lib/crm/invoice";
import { Pill } from "../../_components/ui";

export function InvoiceStatusPill({ status }: { status: string }) {
  const s = INVOICE_STATUS[status as InvoiceStatus] ?? { label: status, tone: "neutral" as const, icon: "•" };
  return <Pill tone={s.tone} icon={s.icon}>{s.label}</Pill>;
}
