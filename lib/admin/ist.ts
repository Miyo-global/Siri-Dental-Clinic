const IST_OFFSET_MS = 330 * 60 * 1000;

export function istLocalToUtc(local: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local.trim());
  if (!m) throw new Error("Enter a valid date and time.");
  const [, y, mo, d, h, mi] = m.map(Number);
  const utc = Date.UTC(y, mo - 1, d, h, mi) - IST_OFFSET_MS;
  const check = new Date(utc + IST_OFFSET_MS);
  if (check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) throw new Error("Enter a valid date and time.");
  return new Date(utc);
}

export function utcToIstLocal(d: Date): string {
  return new Date(d.getTime() + IST_OFFSET_MS).toISOString().slice(0, 16);
}

export const istDayKey = (d: Date) => utcToIstLocal(d).slice(0, 10);

// Built by hand, not with Intl: Node and Safari ship different ICU data, so Intl output differed
// between server and browser and broke hydration in client components.
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function ist(d: Date | string) {
  const t = new Date(new Date(d).getTime() + IST_OFFSET_MS);
  return { day: t.getUTCDate(), mon: MONTHS[t.getUTCMonth()], year: t.getUTCFullYear(), h: t.getUTCHours(), m: t.getUTCMinutes() };
}
export const formatIstDate = (d: Date | string | null | undefined) => {
  if (!d) return "";
  const x = ist(d);
  return `${x.day} ${x.mon} ${x.year}`;
};
export const formatIst = (d: Date | string | null | undefined) => {
  if (!d) return "";
  const x = ist(d);
  return `${x.day} ${x.mon} ${x.year}, ${x.h % 12 || 12}:${String(x.m).padStart(2, "0")} ${x.h < 12 ? "am" : "pm"} IST`;
};

export function monthGrid(ym: string): { key: string; inMonth: boolean }[] {
  const [y, m] = ym.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const start = new Date(first.getTime() - ((first.getUTCDay() + 6) % 7) * 86400000);
  const cells: { key: string; inMonth: boolean }[] = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(start.getTime() + i * 86400000);
    cells.push({ key: d.toISOString().slice(0, 10), inMonth: d.getUTCMonth() === m - 1 });
  }
  return cells;
}

export function istMonthRange(ym: string): { from: Date; to: Date } {
  const [y, m] = ym.split("-").map(Number);
  return { from: new Date(Date.UTC(y, m - 1, 1) - IST_OFFSET_MS), to: new Date(Date.UTC(y, m, 1) - IST_OFFSET_MS) };
}

export function shiftMonth(ym: string, delta: number): string {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
}
