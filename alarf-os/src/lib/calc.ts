/** Every figure and piece of wording that depends on a project's numbers. The tests run it directly, so imports name the file in full. */
import { count } from "./words.ts";

/** Choices that are policy, not arithmetic. Change them here and the whole app follows. */
export const POLICY = { yearDays: 365, budgetWarn: 80, waitLong: 90, waitLate: 180, duplicateDays: 14 };
export const STATUSES = ["Deal", "Reno", "Untuk Dijual", "Terjual"] as const;
export const OWNER_PAY = "Bayaran kepada owner";
export const CATEGORIES = ["Renovasi", "Bahan binaan", "Upah pekerja", OWNER_PAY, "Perabot & hiasan", "Guaman", "Duti setem", "Komisen ejen", "Faedah loan", "Bil & penyelenggaraan", "Cukai", "Pengiklanan", "Lain-lain"];
/** Categories that count against the renovation budget. The database view project_summary lists the same four. */
export const RENO = ["Renovasi", "Bahan binaan", "Upah pekerja", "Perabot & hiasan"];
/** What happens between a booking and the money arriving. */
export const SALE_STEPS = [["sold_date", "Booking"], ["spa_date", "SPA"], ["loan_date", "Loan approved"], ["paid_date", "Money received"]] as const;
export const DOCS = ["Mutual agreement", "Power of attorney", "Geran", "Lain-lain"];
export const TYPES = ["Teres 1 tingkat", "Teres 2 tingkat", "Apartment", "Kondominium", "Flat", "Townhouse", "Semi-D", "Banglo", "Kedai", "Tanah", "Lain-lain"];
export type Status = (typeof STATUSES)[number];
export type Money = { status: string; deal_price: number; target_price: number | null; sale_price: number | null; spent: number; advance: number } & Costs;
/** What each kind of cost is expected to come to, and what has been paid of it so far. */
export type Costs = { reno_budget: number | null; reno_spent: number; agent_fee: number | null; agent_spent: number; snp_fee: number | null; mutual_fee: number | null; legal_spent: number; done_costs?: string[]; closed_on?: string | null; owner_settled?: number };
export type CostKey = "reno" | "agent" | "legal";
export type Dates = { status: string; deal_date: string | null; listed_date: string | null; ready_date: string | null; agreement_signed: string | null; poa_signed: string | null; sold_date: string | null };

export const sen = (n: number) => Math.round(n * 100) / 100;

/** Expected costs beside what is recorded in Expenses, so a cost is never counted twice. Both lawyers share one expense category, so they are compared together. */
export function costLines(p: Costs) {
  const row = (key: CostKey, label: string, plan: number, paid: number) => { const done = Boolean(p.closed_on) || (p.done_costs ?? []).includes(key); return { key, label, plan, paid, done, left: done ? 0 : sen(Math.max(0, plan - paid)) }; };
  return [row("reno", "Renovation", p.reno_budget ?? 0, p.reno_spent), row("agent", "Agent fees", p.agent_fee ?? 0, p.agent_spent), row("legal", "Lawyer fees", sen((p.snp_fee ?? 0) + (p.mutual_fee ?? 0)), p.legal_spent)].filter((x) => x.plan > 0);
}
export const costs = (p: Costs) => costLines(p).map(({ label, plan, paid, left }) => ({ label, plan, paid, left }));

/**
 * The owner is paid a net price (deal_price) out of the sale, so capital is only the money paid out along the way.
 * Payments to the owner that come off the net price (advance) are capital, but not an extra cost.
 * Expected costs not paid yet (outstanding) count before and after the sale, until they are paid, marked as finished, or the project is closed. So selling a house never makes its profit jump.
 * floor is the whole cost of the project, and so the lowest sale price without a loss. Until the sale the target price stands in and the result is an estimate.
 * roi is the return on Al-Arf's own capital: profit against what was paid out and what is still to be paid out.
 */
export function money(p: Money) {
  const isSold = p.status === "Terjual", price = isSold ? p.sale_price : p.target_price;
  const outstanding = sen(costLines(p).reduce((n, x) => n + x.left, 0)), settled = p.owner_settled ?? 0;
  const capital = sen(p.spent), cost = sen(p.spent - p.advance), floor = sen(Math.max(p.deal_price, p.advance + settled) + cost + outstanding), all = sen(capital + outstanding), profit = price === null ? null : sen(price - floor);
  return { capital, cost, outstanding, floor, ownerDue: sen(Math.max(0, p.deal_price - p.advance - settled)), price, profit, roi: profit === null || all <= 0 ? null : (profit * 100) / all, estimate: !isSold };
}

/** Profit from costs already recorded only, which is what the tax estimate uses. Costs that are only expected never lower it. */
export const recordedProfit = (p: Money) => { const m = money(p); return m.profit === null ? null : sen(m.profit + m.outstanding); };

/** Renovation spending against its budget: "near" from 80%, "over" once it is passed. Null when no budget is set. */
export function budget(p: { reno_budget: number | null; reno_spent: number }) {
  if (!p.reno_budget) return null;
  const used = (p.reno_spent * 100) / p.reno_budget, left = sen(p.reno_budget - p.reno_spent);
  return { limit: p.reno_budget, spent: p.reno_spent, left, used, level: left < 0 ? "over" as const : used >= POLICY.budgetWarn ? "near" as const : "ok" as const };
}

export const dayNo = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / 864e5;
/** The first of the two agreements to be signed. */
const signedOn = (p: { agreement_signed: string | null; poa_signed: string | null }) => [p.agreement_signed, p.poa_signed].filter((d) => d !== null).sort()[0];
/** Days to the booking: "ready" counts from when the house was both finished and advertised, or from signing if neither date is known. Dates after the sale are ignored. */
export function daysToSell(p: Dates, from: "ready" | "signed" = "ready") {
  const end = p.sold_date;
  if (p.status !== "Terjual" || !end) return null;
  const signed = signedOn(p), ready = [p.ready_date, p.listed_date].filter((d) => d !== null && d <= end).sort().at(-1);
  const start = from === "ready" ? (ready ?? signed) : signed;
  return start && start <= end ? dayNo(end) - dayNo(start) : null;
}
export const daysText = (n: number) => (n === 0 ? "Same day" : count(n, "day"));

/** Where a sale has got to. Null while the house is unsold. */
export function saleStep(p: { status: string; sold_date: string | null; spa_date: string | null; loan_date: string | null; paid_date: string | null }, now = today()) {
  if (p.status !== "Terjual" || !p.sold_date) return null;
  const last = SALE_STEPS.filter(([k]) => p[k]).at(-1)!;
  return { label: last[1], received: Boolean(p.paid_date), days: Math.max(0, dayNo(now) - dayNo(p.sold_date)) };
}
/** How long an unsold house has waited since the first of its two agreements was signed: "long" from 90 days, "late" from 180. */
export function waiting(p: { status: string; agreement_signed: string | null; poa_signed: string | null }, now = today()) {
  const since = signedOn(p);
  if (p.status === "Terjual" || !since || since > now) return null;
  const days = dayNo(now) - dayNo(since);
  return { since, days, level: days >= POLICY.waitLate ? "late" as const : days >= POLICY.waitLong ? "long" as const : "ok" as const };
}

export function totals(list: (Money & Dates & { paid_date: string | null; archived_at?: string | null })[]) {
  // An archived project leaves the working lists, but its money still counts.
  const done = list.filter((p) => p.status === "Terjual"), open = list.filter((p) => p.status !== "Terjual");
  const sum = (a: number[]) => sen(a.reduce((n, v) => n + v, 0));
  const profit = sum(done.map((p) => money(p).profit ?? 0)), capital = sum(done.map((p) => money(p).capital + money(p).outstanding));
  const due = done.filter((p) => !p.paid_date), pending = sum(due.map((p) => money(p).profit ?? 0));
  const average = (from: "ready" | "signed") => { const d = done.map((p) => daysToSell(p, from)).filter((n) => n !== null); return d.length ? Math.round(sum(d) / d.length) : null; };
  return { active: sum([...open, ...due].map((p) => money(p).capital)), profit, received: sen(profit - pending), pending, due: due.length, roi: capital > 0 ? (profit * 100) / capital : null, days: average("ready"), signedDays: average("signed"), sold: done.length, open: open.filter((p) => !p.archived_at).length };
}

/** "RM 12,500.50" → 12500.5. Anything unclear is refused rather than guessed. */
export function readRM(s: string) {
  const t = s.replace(/^\s*RM/i, "").replace(/[,\s]/g, "");
  return /^\d{1,11}(\.\d{1,2})?$/.test(t) ? Number(t) : null;
}
export function rm(n: number | null | undefined) {
  if (n === null || n === undefined) return "–";
  const v = Math.abs(n).toLocaleString("en-MY", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 });
  return `${n < 0 ? "−" : ""}RM${v}`;
}
export const pct = (n: number | null) => (n === null ? "–" : `${n < 0 ? "−" : ""}${Math.abs(n).toFixed(1)}%`);

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function day(iso: string | null) {
  if (!iso) return "–";
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}
/** Today in Malaysia, whatever the device or server clock is set to. */
export const today = () => new Date(Date.now() + 288e5).toISOString().slice(0, 10);

/** Agreements of unsold projects that end within 60 days or have ended, soonest first. */
export function expiries<T extends { status: string; archived_at?: string | null; agreement_end: string | null; poa_end: string | null }>(list: T[], now = today()) {
  return list.filter((p) => p.status !== "Terjual" && !p.archived_at).flatMap((p) => ([["Agreement", p.agreement_end], ["Power of attorney", p.poa_end]] as const).flatMap(([what, end]) => (end ? [{ p, what, end, left: dayNo(end) - dayNo(now) }] : [])))
    .filter((x) => x.left <= 60).sort((a, b) => a.left - b.left);
}
export const leftText = (n: number) => (n < 0 ? `ended ${count(-n, "day")} ago` : n === 0 ? "ends today" : `ends in ${count(n, "day")}`);

/** The player address for YouTube and Google Drive links; null for sites that can only be opened. */
export function videoEmbed(link: string) {
  let u: URL;
  try { u = new URL(link); } catch { return null; }
  const host = u.hostname.replace(/^(www|m)\./, ""), parts = u.pathname.split("/").filter(Boolean);
  const id = host === "youtu.be" ? parts[0] : host === "youtube.com" ? (parts[0] === "watch" ? u.searchParams.get("v") : ["shorts", "embed", "live"].includes(parts[0]) ? parts[1] : null) : null;
  if (id && /^[\w-]{11}$/.test(id)) return `https://www.youtube-nocookie.com/embed/${id}`;
  if (host === "drive.google.com" && parts[0] === "file" && /^[\w-]+$/.test(parts[2] ?? "")) return `https://drive.google.com/file/d/${parts[2]}/preview`;
  return null;
}

export function waLink(phone: string | null) {
  const d = (phone ?? "").replace(/\D/g, "").replace(/^0/, "60");
  return d.length >= 9 ? `https://wa.me/${d}` : null;
}

export type Lang = "en" | "ms";
export function caption(p: Dates & { name: string; area: string | null; sale_price: number | null }, s: { company: string; phone: string | null; handle: string | null }, days: number | null, showPrice: boolean, lang: Lang = "en") {
  const sold = p.status === "Terjual", ms = lang === "ms", title = `${p.name}${p.area && !p.name.includes(p.area) ? `, ${p.area}` : ""}`, price = showPrice && p.sale_price ? rm(p.sale_price) : null;
  const time = days === null ? null : ms ? (days === 0 ? "Terjual pada hari yang sama." : `Terjual dalam masa ${days} hari.`) : days === 0 ? "Sold on the same day." : `Sold in ${count(days, "day")}.`;
  const lines = sold
    ? [`${ms ? "TERJUAL" : "SOLD"}! ${title}`, "", ms ? "Dari rumah lama kepada rumah yang sedia diduduki." : "From a tired old house to one that is ready to move into.", ...(time ? [time] : []), ...(price ? [`${ms ? "Harga jual" : "Sale price"}: ${price}`] : [])]
    : [`${ms ? "Sebelum dan selepas" : "Before and after"}: ${p.name}`, "", ms ? `Satu lagi projek ubah suai kami${p.area ? ` di ${p.area}` : ""}.` : `Another of our renovation projects${p.area ? ` in ${p.area}` : ""}.`];
  const contact = [s.phone && `WhatsApp ${s.phone}`, s.handle].filter(Boolean).join(" · ");
  return [...lines, "", ms ? "Ada rumah lama yang nak dilepaskan? Hubungi kami." : "Have an old house to let go? Talk to us.", s.company, ...(contact ? [contact] : []), "", ms ? "#SebelumSelepas #FlipRumah #RumahMalaysia #Hartanah" : "#BeforeAndAfter #HouseFlipping #MalaysiaProperty #RealEstate"].join("\n");
}
