// Everything is shown and entered in Malaysian time (UTC+8, no daylight saving),
// whatever time zone the server or browser runs in.
const TZ = "Asia/Kuala_Lumpur";
const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { timeZone: TZ, ...o });

const dateF = fmt({ day: "numeric", month: "short", year: "numeric" });
const dateTimeF = fmt({ day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true });
const timeF = fmt({ hour: "numeric", minute: "2-digit", hour12: true });
const isoF = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });
const hmF = fmt({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

type D = string | Date | null | undefined;
const toDate = (v: string | Date) =>
  typeof v === "string" ? new Date(/^\d{4}-\d{2}-\d{2}$/.test(v) ? `${v}T00:00:00+08:00` : v) : v;

export const formatDate = (v: D) => (v ? dateF.format(toDate(v)) : "–");
export const formatDateTime = (v: D) => (v ? dateTimeF.format(toDate(v)) : "–");
export const formatTime = (v: D) => (v ? timeF.format(toDate(v)) : "–");
/** 2026-12-22 */
export const isoDay = (v: string | Date = new Date()) => isoF.format(toDate(v));
/** Value for <input type="datetime-local"> */
export const toLocalInput = (v: D) => (v ? `${isoDay(v)}T${hmF.format(toDate(v))}` : "");
/** datetime-local value → ISO timestamp */
export const fromLocalInput = (v: string) => new Date(`${v}:00+08:00`).toISOString();

export function addDays(day: string, n: number) {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function relativeDay(v: string | Date) {
  const day = isoDay(v);
  const today = isoDay();
  if (day === today) return "Today";
  if (day === addDays(today, 1)) return "Tomorrow";
  if (day === addDays(today, -1)) return "Yesterday";
  return formatDate(v);
}

export const formatRM = (v: number | null | undefined) =>
  v == null ? "–" : `RM ${v.toLocaleString("en-MY", { maximumFractionDigits: v % 1 ? 2 : 0, minimumFractionDigits: v % 1 ? 2 : 0 })}`;
export const formatNumber = (v: number | null | undefined, unit = "") =>
  v == null ? "–" : `${v.toLocaleString("en-MY", { maximumFractionDigits: 2 })}${unit ? ` ${unit}` : ""}`;

/** Same rule as normalize_phone() in the database. */
export function normalizePhone(p: string | null | undefined) {
  const d = (p ?? "").replace(/\D/g, "");
  if (!d) return "";
  if (d.startsWith("00")) return d.slice(2);
  return d.startsWith("0") ? `6${d}` : d;
}
export const whatsappUrl = (phone: string | null | undefined, text?: string) =>
  `https://wa.me/${normalizePhone(phone)}${text ? `?text=${encodeURIComponent(text)}` : ""}`;

/** Standard reducing-balance home loan repayment. */
export function monthlyInstallment(price: number, marginPct: number, ratePct: number, years: number) {
  const principal = price * (marginPct / 100);
  const n = years * 12;
  const r = ratePct / 100 / 12;
  return r === 0 ? principal / n : (principal * r) / (1 - (1 + r) ** -n);
}

/** The name a person goes by: "Ahmad Ikhwan Arif" is greeted as Ikhwan, not Ahmad. */
export function callName(fullName: string) {
  const parts = fullName.trim().split(/\s+/);
  const lead = /^(ahmad|mohd\.?|mohamm?[ae]d|muhamm?[ae]d|muhd\.?|md\.?|nurul?|siti|wan|nik|syed|sharifah)$/i;
  return parts.find((w, i) => !lead.test(w) || i === parts.length - 1) ?? "";
}
