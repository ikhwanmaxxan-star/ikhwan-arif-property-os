/** What the Property 360 page says about one project: what needs attention, what comes next, its dates and its history. The tests run it directly, so imports name the file in full. */
import { DOCS, OWNER_PAY, SALE_STEPS, budget, day, expiries, leftText, rm, today } from "./calc.ts";
import type { position } from "./returns.ts";
import type { Activity, Doc, Expense, Project, SaleMoney, Task } from "./types";
import { count, en } from "./words.ts";

type X = ReturnType<typeof position>;
export type Note = { title: string; note: string; href: string; level: "bad" | "warn" | "todo" };

/** The steps every project goes through, in order. */
export const STEPS = [["agreement_signed", "Agreement signed"], ["ready_date", "Renovation finished"], ...SALE_STEPS] as const;
export const nextStep = (p: Project) => (p.closed_on ? null : STEPS.find(([k]) => !p[k])?.[1] ?? null);
export const openTasks = (list: Task[]) => list.filter((t) => !t.done_at);
export const late = (t: Task, now = today()) => !t.done_at && t.due_on !== null && t.due_on < now;
/** Documents that show who may sell the house. */
export const LEGAL_DOCS = DOCS.filter((d) => d !== "Lain-lain");

/** Warnings first, then what is still to be done. An archived project asks for nothing. */
export function attention(d: { project: Project; expenses: Pick<Expense, "voided_at" | "receipt_path" | "no_receipt" | "id">[]; docs: Pick<Doc, "kind">[]; tasks: Task[]; slips: string[] }, x: X, now = today()): Note[] {
  const { project: p } = d, sold = p.status === "Terjual", at = `/projek/${p.id}`, edit = `${at}/edit`, out: Note[] = [];
  if (p.archived_at) return out;
  const add = (level: Note["level"], title: string, note: string, href: string) => out.push({ level, title, note, href });

  if (!sold) {
    for (const e of expiries([p], now)) add(e.left <= 30 ? "bad" : "warn", `${e.what} ${leftText(e.left)}`, day(e.end), edit);
    const unsigned = [!p.agreement_signed && "mutual agreement", !p.poa_signed && "power of attorney"].filter((s) => s !== false).join(" and ");
    if (unsigned && x.capital > 0) add("bad", `No signing date for the ${unsigned}`, `Al-Arf has already paid out ${rm(x.capital)} on this house`, edit);
  }
  if (x.profit !== null && x.profit < 0) add("bad", sold ? "This project makes a loss" : "Heading for a loss", `${rm(-x.profit)} below the lowest safe price of ${rm(x.floor)}`, `${at}?tab=kira`);
  const b = budget(p);
  if (!sold && b && b.level !== "ok") add(b.level === "over" ? "bad" : "warn", b.level === "over" ? "Renovation is over budget" : "Renovation budget is nearly used up", `${rm(b.spent)} of ${rm(b.limit)} used (${Math.floor(b.used)}%)`, `${at}?tab=gambar`);
  for (const t of d.tasks.filter((t) => late(t, now))) add("bad", `Task late: ${t.title}`, `Was due on ${day(t.due_on)}`, `${at}?tab=tugas`);

  if (!p.closed_on) for (const t of x.toClose) add("todo", t, "Needed before the project can be closed", `${at}?tab=${t.startsWith("Pay the outstanding") ? "kira" : "jualan"}`);
  const has = new Set(d.docs.map((x) => x.kind)), need = DOCS.slice(0, 2).filter((k) => !has.has(k));
  if (need.length && !p.closed_on) add("todo", `Upload the signed ${need.map((k) => k.toLowerCase()).join(" and ")}`, "So it is safe and easy to find", `${at}?tab=dokumen`);
  if (!sold && p.target_price === null) add("todo", "Enter a target price", "Without it there is no projected profit", edit);
  if (!sold && x.missing.length) add("todo", `Enter the expected ${x.missing.join(", ")}`, "Until then the projected profit may be too high", edit);
  const slips = new Set(d.slips), bare = d.expenses.filter((e) => !e.voided_at && !e.receipt_path && !e.no_receipt && !slips.has(e.id)).length;
  if (bare) add("todo", `Attach ${count(bare, "receipt")}`, "Needed for the audit", `${at}?tab=belanja`);
  const rank = { bad: 0, warn: 1, todo: 2 };
  return out.sort((a, z) => rank[a.level] - rank[z.level]);
}

export type Event = { on: string; title: string; note?: string; ahead: boolean };
/** Every dated event of a project, oldest first. It is read from the records, so it also covers what happened before the history began. */
export function timeline(d: { project: Project; expenses: Expense[]; sale: SaleMoney[]; tasks: Task[] }, now = today()): Event[] {
  const { project: p } = d, out: Event[] = [], add = (on: string | null, title: string, note?: string) => { if (on) out.push({ on, title, note, ahead: on > now }); };
  add(p.deal_date, "Deal agreed", `Owner's net price ${rm(p.deal_price)}`);
  add(p.agreement_signed, "Mutual agreement signed"); add(p.poa_signed, "Power of attorney signed");
  const live = d.expenses.filter((e) => !e.voided_at && !e.refund), first = live.map((e) => e.spent_on).sort()[0];
  add(first ?? null, "First expense paid");
  for (const e of live.filter((e) => e.category === OWNER_PAY)) add(e.spent_on, "Payment to the owner", rm(e.amount));
  add(p.ready_date, "Renovation finished"); add(p.listed_date, "Advertised");
  add(p.sold_date, "Booked by a buyer", p.sale_price ? `Sale price ${rm(p.sale_price)}` : undefined); add(p.spa_date, "SPA signed"); add(p.loan_date, "Buyer's loan approved");
  for (const m of d.sale.filter((m) => !m.voided_at)) add(m.on_date, m.kind === "in" ? "Payment from the buyer" : m.kind === "refund" ? "Money returned to the buyer" : "Owner paid from the sale", rm(m.amount));
  add(p.paid_date, "Sale money received in full"); add(p.closed_on, "Project closed");
  if (p.status !== "Terjual") { add(p.agreement_end, "Mutual agreement ends"); add(p.poa_end, "Power of attorney ends"); }
  for (const t of d.tasks) if (!t.done_at) add(t.due_on, `Task due: ${t.title}`);
  return out.map((e, i) => ({ e, i })).sort((a, b) => a.e.on.localeCompare(b.e.on) || a.i - b.i).map(({ e }) => e);
}

const FIELD: Record<string, string> = {
  name: "Name", area: "Area", address: "Address", property_type: "House type", status: "Status", deal_price: "Owner's net price", target_price: "Target price", sale_price: "Sale price", deal_date: "Deal date", listed_date: "Advertised from", ready_date: "Renovation finished", sold_date: "Booking", agreement_signed: "Agreement signed", poa_signed: "Power of attorney signed", agreement_end: "Agreement ends", poa_end: "Power of attorney ends", spa_date: "SPA", loan_date: "Loan approved", paid_date: "Money received in full", closed_on: "Closed on", archived_at: "Archived", done_costs: "Costs with nothing more to pay", reno_budget: "Renovation budget", agent_fee: "Agent fees", snp_fee: "Lawyer fees, S&P", mutual_fee: "Lawyer fees, agreement and PA", owner: "Owner", responsible: "Responsible person", notes: "Notes",
  amount: "Amount", category: "Category", spent_on: "Date", paid_to: "Paid to", advance: "Taken off the net price", refund: "Refund", receipt_path: "Receipt", slip_path: "Slip", reference: "Reference no.", title: "Title", due_on: "Due date", staff: "Given to", open: "Page open", price: "Price", beds: "Bedrooms", baths: "Bathrooms", sqft: "Size", about: "Description", lang: "Language",
};
const MONEY = /price$|fee$|budget$|^amount$/, COST: Record<string, string> = { reno: "Renovation", agent: "Agent fees", legal: "Lawyer fees" };
function shown(k: string, v: unknown): string {
  if (v === null || v === undefined || v === "") return k === "responsible" || k === "staff" ? "you" : "empty";
  if (typeof v === "boolean") return v ? "yes" : "no";
  if (Array.isArray(v)) return v.length ? v.map((x) => COST[String(x)] ?? String(x)).join(", ") : "none";
  if (MONEY.test(k)) return rm(Number(v));
  return /^\d{4}-\d\d-\d\d$/.test(String(v)) ? day(String(v)) : k === "status" || k === "category" || k === "property_type" ? en(String(v)) : String(v);
}
/** "Status: Deal → Reno". Long text, files and time stamps only say that they changed. */
export function changes(c: Record<string, unknown[]> | undefined) {
  return Object.entries(c ?? {}).map(([k, [was, is]]) => { const name = FIELD[k] ?? k.replaceAll("_", " "); return k === "archived_at" ? (is ? "Archived" : "Restored") : k === "notes" || k === "about" ? `${name} changed` : k.endsWith("_path") ? `${name} ${is ? (was ? "replaced" : "attached") : "removed"}` : `${name}: ${shown(k, was)} → ${shown(k, is)}`; });
}

const SUBJECT: Record<string, string> = { projects: "Project", expenses: "Expense", vouchers: "Voucher", sale_money: "Sale money", media: "Photo", documents: "Document", listings: "Sale page", tasks: "Task" };
const SALE = { in: "received from the buyer", refund: "returned to the buyer", owner: "paid to the owner" } as const;
export type Entry = { id: string; at: string; title: string; notes: string[]; n: number };
/** The history in words, newest first. Photos added or removed together become one line. */
export function history(list: Activity[]): Entry[] {
  const out: (Entry & { key: string | null })[] = [];
  for (const a of list) {
    const t = a.detail, photo = a.subject === "media", video = photo && t.kind === "video";
    const what = [t.amount !== undefined && rm(Number(t.amount)), a.subject === "expenses" && t.category && en(String(t.category)), a.subject === "expenses" && t.refund === true && "refund", t.paid_to ?? t.payee, a.subject === "sale_money" && SALE[t.kind as keyof typeof SALE], a.subject === "documents" && `${en(String(t.kind))}, ${t.name}`, t.title].filter(Boolean).join(" · ");
    const name = video ? "Video" : photo ? `${t.kind === "before" ? "Before" : "After"} photo` : a.subject === "vouchers" && t.no ? `Voucher PV-${String(t.no).padStart(4, "0")}` : SUBJECT[a.subject] ?? a.subject;
    const key = photo ? `${name}${a.action}${a.at.slice(0, 13)}` : null, last = out.at(-1);
    if (key && last?.key === key) { last.n++; last.title = `${last.n} ${name.toLowerCase()}s ${a.action}`; continue; }
    out.push({ id: a.id, at: a.at, n: 1, key, title: `${name} ${a.action}`, notes: [...(what ? [what] : []), ...(t.void_reason && a.action === "cancelled" ? [`Reason: ${t.void_reason}`] : []), ...changes(t.changes as Record<string, unknown[]> | undefined)] });
  }
  return out.map(({ id, at, title, notes, n }) => ({ id, at, title, notes, n }));
}
/** Date and time in Malaysia. */
export const when = (at: string) => { const t = new Date(Date.parse(at) + 288e5).toISOString(); return { on: t.slice(0, 10), time: t.slice(11, 16) }; };
