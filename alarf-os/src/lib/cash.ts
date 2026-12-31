/** Cash now, the forecast and the what-if. Everything here is worked out from records and never written back. The tests run it directly, so imports name the file in full. */
import { dayNo, money, sen, type Dates, type Status } from "./calc.ts";
import { INTEREST, REPAY, ledger, loans, type Entry } from "./finance.ts";
import { DEDUCTIONS, type Line } from "./payslip.ts";
import { position, type Position } from "./returns.ts";

export const HORIZON = 365;
/** `dates` holds the day the buyer's money is expected, for each project where the owner chose one. */
export type Rules = { reserve: number; big: number; renoDays: number; sellDays: number; moneyDays: number; overhead: number | null; dates: Record<string, string> };
export const RULES: Rules = { reserve: 0, big: 20000, renoDays: 90, sellDays: 90, moneyDays: 120, overhead: null, dates: {} };
export const readRules = (v: Partial<Rules> | null | undefined): Rules => ({ ...RULES, ...(v ?? {}), dates: v?.dates ?? {} });

export type Kind = "cost" | "owner" | "sale" | "loan" | "other";
export type Certainty = "confirmed" | "expected" | "tentative";
/** Money the owner expects. A monthly one moves on with `times_done`; its day never drifts, as each date is counted from `start_on`. */
export type Plan = {
  id: string; kind: Kind; flow: "in" | "out"; title: string; amount: number; start_on: string; monthly: boolean; until: string | null; times_done: number; certainty: Certainty;
  project_id: string | null; party: string | null; notes: string | null; not_recorded: boolean; cancelled_at: string | null; created_at: string;
};
/** What the bank and cash really held on a day. `forecast` is what the app expected for each day after it, on that day. */
export type Check = { id: string; on_date: string; amount: number; notes: string | null; forecast: number[] | null; counted_at: string };
export type Move = { on: string; at: string; amount: number; name: string; href: string; assumed?: boolean };
export type Event = { on: string; amount: number; name: string; certainty: Certainty | "overdue"; type: Kind | "reno" | "staff" | "running"; href: string; note?: string; was?: string; house?: string; sale?: boolean; sold?: boolean };

export type House = Position & Dates & { id: string; no: number; name: string; status: Status; archived_at: string | null; spa_date: string | null; loan_date: string | null };
export type Slip = { staff_id: string; name: string; month: string; paid_on: string; net: number; deductions: Line[]; employer: Line[]; voided_at: string | null; created_at: string };
export type Facts = {
  projects: House[]; expenses: { amount: number; spent_on: string; refund: boolean; category: string; project_id: string; created_at: string }[]; entries: (Entry & { created_at: string })[];
  sale: { project_id: string; kind: "in" | "refund" | "owner"; on_date: string; amount: number; voided_at: string | null; created_at: string }[]; slips: Slip[]; staff: { id: string; name: string; basic: number; active: boolean }[]; plans: Plan[]; checks: Check[]; rules: Rules;
};

const sum = (list: number[]) => list.reduce((n, v) => n + Math.round(v * 100), 0) / 100;
export const plus = (d: string, n: number) => new Date((dayNo(d) + n) * 864e5).toISOString().slice(0, 10);
/** The same day `n` months on, or that month's last day when it is shorter. */
export function addMonths(d: string, n: number) { const [y, m, day] = d.split("-").map(Number), last = new Date(Date.UTC(y, m + n, 0)).getUTCDate(); return new Date(Date.UTC(y, m - 1 + n, Math.min(day, last))).toISOString().slice(0, 10); }
const max = (...d: string[]) => d.reduce((a, b) => (a > b ? a : b));
/** EPF, SOCSO, EIS and PCB for one payslip: paid by the 15th of the next month. */
const statutory = (s: Pick<Slip, "deductions" | "employer">) => sum([...s.deductions.filter((l) => DEDUCTIONS.some((d) => d.label === l.label)), ...s.employer].map((l) => l.amount));
const fifteenth = (month: string) => `${addMonths(`${month.slice(0, 7)}-01`, 1).slice(0, 8)}15`;

/** Money that really moved, from every place it is recorded. Costs the director paid personally never touched company cash. */
export function moves(f: Facts): Move[] {
  const no = new Map(f.projects.map((p) => [p.id, p.no])), of = (id: string) => `Project ${no.get(id) ?? "?"}`;
  return [
    ...f.expenses.map((e) => ({ on: e.spent_on, at: e.created_at, amount: e.refund ? e.amount : -e.amount, name: `${of(e.project_id)}: ${e.refund ? "refund" : "expense"}`, href: `/projek/${e.project_id}?tab=belanja` })),
    ...f.entries.filter((e) => !e.voided_at && e.account !== "Director").map((e) => ({ on: e.on_date, at: e.created_at, amount: ledger(e.ledger).flow === "in" ? e.amount : -e.amount, name: e.ledger, href: "/kewangan" })),
    ...f.sale.filter((s) => !s.voided_at).map((s) => ({ on: s.on_date, at: s.created_at, amount: s.kind === "in" ? s.amount : -s.amount, name: `${of(s.project_id)}: ${{ in: "from the buyer", refund: "returned to the buyer", owner: "paid to the owner" }[s.kind]}`, href: `/projek/${s.project_id}?tab=jualan` })),
    ...f.slips.filter((s) => !s.voided_at).flatMap((s) => [{ on: s.paid_on, at: s.created_at, amount: -s.net, name: `Salary: ${s.name}`, href: "/staf" }, ...(statutory(s) ? [{ on: fifteenth(s.month), at: s.created_at, amount: -statutory(s), name: `EPF, SOCSO, EIS and PCB: ${s.name}`, href: "/staf", assumed: true }] : [])]),
  ];
}
/** Counted after a balance: anything dated later, and anything of the same day keyed in after it. A record dated earlier is already inside the balance. */
const after = (c: Check, m: Move) => m.on > c.on_date || (m.on === c.on_date && !m.assumed && Date.parse(m.at) > Date.parse(c.counted_at));

/** The last balance the owner gave, moved on by what was recorded since. Null until there is one. */
export function cashNow(f: Facts, now: string) {
  const c = [...f.checks].filter((x) => x.on_date <= now).sort((a, b) => a.on_date.localeCompare(b.on_date)).at(-1); if (!c) return null;
  const since = moves(f).filter((m) => m.on <= now && after(c, m)).sort((a, b) => b.on.localeCompare(a.on));
  return { check: c, since, amount: sum([c.amount, ...since.map((m) => m.amount)]), age: dayNo(now) - dayNo(c.on_date) };
}

export const nextOn = (p: Pick<Plan, "start_on" | "monthly" | "times_done">) => (p.monthly ? addMonths(p.start_on, p.times_done) : p.start_on);
export const isOpen = (p: Pick<Plan, "start_on" | "monthly" | "times_done" | "until" | "cancelled_at" | "title" | "flow" | "amount">) => !p.cancelled_at && (p.monthly ? !p.until || nextOn(p) <= p.until : p.times_done === 0);
/** A recorded payment that looks like this plan: same direction and amount, within 14 days, keyed in after the plan. One payment answers one plan only. */
export function recorded(f: Facts, now: string) {
  const free = moves(f).filter((m) => !m.assumed && m.on <= now), out = new Map<string, Move>();
  for (const p of f.plans.filter((x) => isOpen(x) && !x.not_recorded).sort((a, b) => nextOn(a).localeCompare(nextOn(b)))) {
    const i = free.findIndex((m) => m.amount === (p.flow === "in" ? p.amount : -p.amount) && Math.abs(dayNo(m.on) - dayNo(nextOn(p))) <= 14 && m.at > p.created_at);
    if (i >= 0) out.set(p.id, free.splice(i, 1)[0]);
  }
  return out;
}

/** When the buyer's money should arrive. `guess` is true when the app worked it out. */
export function moneyDate(p: House, r: Rules, now: string) {
  if (r.dates[p.id]) return { on: r.dates[p.id], guess: false };
  if (p.status === "Terjual") return { on: plus(p.sold_date ?? now, r.moneyDays), guess: true };
  return { on: plus(max(plus(finish(p, r, now), r.sellDays), plus(now, 30)), r.moneyDays), guess: true };
}
/** The day the house is ready to sell. */
const finish = (p: House, r: Rules, now: string) => (p.status === "Untuk Dijual" || p.ready_date ? max(...[p.ready_date, p.listed_date].filter((d) => d !== null), ...(p.ready_date || p.listed_date ? [] : [now])) : max(plus(p.agreement_signed ?? p.deal_date ?? p.first_spent ?? now, r.renoDays), plus(now, 30)));

/** What is still to come and go for one house. Plans linked to it take the place of the same amount here, so nothing is counted twice. */
function house(p: House, f: Facts, now: string): Event[] {
  const sold = p.status === "Terjual", x = position(p, now); if (p.closed_on || (p.archived_at && !sold)) return [];
  const planned = (k: Kind) => sum(f.plans.filter((q) => q.project_id === p.id && q.kind === k && isOpen(q)).map((q) => (q.monthly ? q.amount * times(q, now) : q.amount)));
  const { on, guess } = moneyDate(p, f.rules, now), name = `Project ${p.no}`, base = { house: p.id, sold }, tab = (t: string) => `/projek/${p.id}?tab=${t}`, out: Event[] = [];
  // Money that should have arrived is not assumed to arrive tomorrow.
  const late = on < now, at = late ? plus(now, 30) : on, done = sold && x.paid, saleDay = done ? plus(now, 7) : at;
  let cover = planned("cost"); const left = (n: number) => { const used = Math.min(cover, n); cover = sen(cover - used); return sen(n - used); };
  const lines = new Map(x.lines.map((l) => [l.key, left(l.left)])), reno = lines.get("reno") ?? 0;
  const price = sen((sold ? x.toCome : p.target_price ?? 0) - planned("sale")), owner = sen(x.ownerDue - planned("owner")), known = sold || p.target_price !== null;

  if (reno > 0) {
    const end = sold || p.status === "Untuk Dijual" || p.ready_date ? plus(now, 30) : finish(p, f.rules, now), n = Math.max(1, Math.floor((dayNo(end) - dayNo(now)) / 14)), each = Math.floor((reno * 100) / n) / 100;
    for (let i = 1; i <= n; i++) out.push({ ...base, on: i === n ? end : plus(now, i * 14), amount: -(i === n ? sen(reno - each * (n - 1)) : each), name: `${name}: renovation still to pay`, note: "Budget left, spread until the work ends", type: "reno", certainty: "expected", href: tab("belanja") });
  }
  if (price > 0 && !done) out.push({ ...base, sale: true, on: at, amount: price, name: `${name}: ${sold ? "from the buyer" : "sale at the target price"}`, note: guess ? "Date estimated" : "Date set by you", type: "sale", certainty: late && sold ? "overdue" : !sold ? "tentative" : p.loan_date ? "confirmed" : "expected", href: tab("jualan"), ...(late ? { was: on } : {}) });
  if (owner > 0 && known) out.push({ ...base, sale: true, on: saleDay, amount: -owner, name: `${name}: owner's net price`, note: done ? "Pay it from the sale money and record it" : "Paid from the sale", type: "owner", certainty: sold ? "confirmed" : "tentative", href: tab("jualan") });
  for (const [k, label] of [["legal", "lawyer fees"], ["agent", "agent fees"]] as const) { const n = lines.get(k) ?? 0; if (n > 0 && known) out.push({ ...base, sale: true, on: saleDay, amount: -n, name: `${name}: ${label}`, note: "Paid when the sale completes", type: "cost", certainty: sold ? "expected" : "tentative", href: tab("belanja") }); }
  return out;
}
/** How many times a monthly plan still falls inside the forecast. */
const dates = (p: Plan, now: string) => { const end = plus(now, HORIZON), out: string[] = []; if (!p.monthly) return [p.start_on]; for (let k = p.times_done; ; k++) { const d = addMonths(p.start_on, k); if (d > end || (p.until && d > p.until)) return out; out.push(d); } };
const times = (p: Plan, now: string) => dates(p, now).length;

const NOT_RUNNING = ["Salary, allowance & wages", "Employer EPF, SOCSO & EIS", INTEREST];
/** Running costs in a month: what the owner set, or the average of the last three full months in Finance. */
export function running(f: Facts, now: string) {
  if (f.rules.overhead !== null) return f.rules.overhead;
  const first = `${now.slice(0, 7)}-01`, from = addMonths(first, -3);
  return sen(sum(f.entries.filter((e) => !e.voided_at && e.account !== "Director" && e.on_date >= from && e.on_date < first && ledger(e.ledger).group === "Expenses" && !NOT_RUNNING.includes(e.ledger)).map((e) => e.amount)) / 3);
}

/** Every payment still to come in the next 12 months, soonest first. */
export function events(f: Facts, now: string): Event[] {
  const end = plus(now, HORIZON), out: Event[] = f.projects.flatMap((p) => house(p, f, now)), seen = recorded(f, now), plans = f.plans.filter((p) => isOpen(p) && !seen.has(p.id));
  const push = (e: Event) => out.push(e.on < now ? { ...e, on: e.amount > 0 ? plus(now, 30) : now, was: e.on, certainty: "overdue" } : e);
  for (const p of plans) for (const on of dates(p, now)) push({ on, amount: p.flow === "in" ? p.amount : -p.amount, name: p.title, certainty: p.certainty, type: p.kind, note: "Planned by you", href: "/kewangan/tunai?lihat=rancang", ...(p.project_id ? { house: p.project_id, sold: f.projects.find((h) => h.id === p.project_id)?.status === "Terjual" } : {}) });

  const key = (s: string | null) => (s ?? "").trim().replace(/\s+/g, " ").toLowerCase(), byHand = new Set(f.plans.filter((p) => p.kind === "loan" && isOpen(p)).map((p) => key(p.party)));
  for (const l of loans(f.entries)) {
    if (l.left <= 0 || !l.repaid || byHand.has(key(l.name))) continue;
    const mine = f.entries.filter((e) => !e.voided_at && key(e.party) === key(l.name)), last = mine.filter((e) => e.ledger === REPAY).map((e) => e.on_date).sort().at(-1)!, on = (k: string) => sum(mine.filter((e) => e.ledger === k && e.on_date === last).map((e) => e.amount)), each = on(REPAY), extra = on(INTEREST);
    for (let k = 1, left = l.left; left > 0 && addMonths(last, k) <= end; k++) { const pay = Math.min(each, left); left = sen(left - pay); push({ on: addMonths(last, k), amount: -sen(pay + extra), name: `${l.name}: instalment`, note: "Same as the last one recorded", type: "loan", certainty: "expected", href: "/kewangan?lihat=pinjaman" }); }
  }
  for (const s of f.staff.filter((x) => x.active)) {
    const last = f.slips.filter((x) => x.staff_id === s.id && !x.voided_at).sort((a, b) => a.month.localeCompare(b.month)).at(-1), net = last ? last.net : s.basic, more = last ? statutory(last) : 0, month = last?.month ?? `${addMonths(now, -1).slice(0, 7)}-01`, payday = last?.paid_on ?? plus(`${now.slice(0, 7)}-01`, -1);
    for (let k = 1; addMonths(payday, k) <= end; k++) {
      // Without a payslip, pay falls on the last day of each month.
      const m = addMonths(month, k), on = last ? addMonths(payday, k) : plus(addMonths(m, 1), -1);
      if (net > 0) push({ on, amount: -net, name: `Salary: ${s.name}`, note: last ? "Same as the last payslip" : "Basic salary", type: "staff", certainty: "expected", href: "/staf" });
      if (more > 0) push({ on: fifteenth(m), amount: -more, name: `EPF, SOCSO, EIS and PCB: ${s.name}`, note: "Same as the last payslip", type: "staff", certainty: "expected", href: "/staf" });
    }
  }
  // Payslips already made whose contributions are not due yet.
  for (const s of f.slips) if (!s.voided_at && statutory(s) && fifteenth(s.month) > now) push({ on: fifteenth(s.month), amount: -statutory(s), name: `EPF, SOCSO, EIS and PCB: ${s.name}`, type: "staff", certainty: "confirmed", href: "/staf" });

  const each = sen(Math.max(0, running(f, now) - sum(plans.filter((p) => p.kind === "other" && p.flow === "out" && p.monthly).map((p) => p.amount))));
  for (let k = 0; each > 0; k++) {
    const first = `${addMonths(`${now.slice(0, 7)}-01`, k)}`, last = plus(addMonths(first, 1), -1), share = k ? 1 : (dayNo(last) - dayNo(now)) / (dayNo(last) - dayNo(first) + 1);
    if (last > end) break; if (share > 0) push({ on: last, amount: -sen(each * share), name: "Other running costs", note: f.rules.overhead === null ? "Average of the last three full months in Finance" : "Amount set by you", type: "running", certainty: "expected", href: "/kewangan" });
  }
  return out.filter((e) => e.on <= end && e.amount !== 0).sort((a, b) => a.on.localeCompare(b.on) || a.amount - b.amount);
}

/** The balance at the end of each day, from today. */
export function balances(open: number, list: Pick<Event, "on" | "amount">[], now: string) {
  const change = new Array<number>(HORIZON + 1).fill(0), t = dayNo(now); for (const e of list) { const i = dayNo(e.on) - t; if (i >= 0 && i <= HORIZON) change[i] += Math.round(e.amount * 100); }
  let n = Math.round(open * 100); return change.map((c) => (n += c) / 100);
}
/** Where the cash is lowest, and what that means against the reserve. `room` is what could be spent today and still leave the reserve untouched on every day. */
export function outlook(b: number[], reserve: number, now: string, days = HORIZON) {
  const list = b.slice(0, days + 1), low = Math.min(...list), at = (i: number) => (i < 0 ? null : plus(now, i));
  return { low, lowOn: at(list.indexOf(low))!, shortOn: at(list.findIndex((n) => n < 0)), underOn: at(list.findIndex((n) => n < reserve)), need: sen(Math.max(0, reserve - low)), room: sen(Math.max(0, low - reserve)) };
}

export type Period = { from: string; to: string; open: number; in: number; out: number; close: number; list: Event[] };
export function periods(open: number, list: Event[], now: string, by: "day" | "week" | "month"): Period[] {
  const spans = by === "month" ? Array.from({ length: 12 }, (_, k) => { const first = addMonths(`${now.slice(0, 7)}-01`, k); return [k ? first : now, plus(addMonths(first, 1), -1)]; }) : Array.from({ length: by === "week" ? 13 : 31 }, (_, k) => (by === "week" ? [plus(now, k * 7), plus(now, k * 7 + 6)] : [plus(now, k), plus(now, k)]));
  let at = open;
  return spans.map(([from, to]) => { const mine = list.filter((e) => e.on >= from && e.on <= to), i = sum(mine.filter((e) => e.amount > 0).map((e) => e.amount)), o = sum(mine.filter((e) => e.amount < 0).map((e) => -e.amount)), start = at; at = sum([at, i, -o]); return { from, to, open: start, in: i, out: o, close: at, list: mine }; });
}

/** Payments that do not wait for a buyer: everything except what is paid out of a sale still to arrive. */
const mustPay = (list: Event[]) => { const waiting = new Set(list.filter((e) => e.type === "sale").map((e) => e.house)); return list.filter((e) => e.amount < 0 && !(e.sale && waiting.has(e.house))); };
/** How long the cash lasts if no money comes in at all. Null: longer than 12 months. */
export function runway(open: number, list: Event[], now: string) { const b = balances(open, mustPay(list), now), i = b.findIndex((n) => n < 0); return i < 0 ? null : i; }
/** Without a single unsold house being sold. */
export const noSales = (list: Event[]) => list.filter((e) => e.sold || !(e.sale || e.type === "sale"));

export type Sim = { houses: number; capital: number; profit: number; months: number; sell: number; money: number; reno: number; price: number; loan: number; instalment: number; withdraw: number; overhead: number };
export const SIM: Sim = { houses: 0, capital: 0, profit: 0, months: 10, sell: 0, money: 0, reno: 0, price: 0, loan: 0, instalment: 0, withdraw: 0, overhead: 0 };
/** A new list with the changes in it. The one given is never touched. */
export function simulate(list: Event[], s: Sim, now: string): Event[] {
  const out = list.map((e) => {
    const day = e.sale || e.type === "sale" ? (e.sold ? s.money : s.sell + s.money) : 0;
    const amount = e.type === "sale" && !e.sold ? sen(e.amount * (1 - s.price / 100)) : e.type === "reno" ? sen(e.amount * (1 + s.reno / 100)) : e.amount;
    return { ...e, on: day ? plus(e.on, day) : e.on, amount };
  }), add = (on: string, amount: number, name: string, type: Event["type"] = "other") => amount && out.push({ on, amount, name, type, certainty: "tentative", href: "" });
  // A new house takes its money over three months and gives it back with the profit once sold.
  const need = s.houses * s.capital, third = sen(need / 3); for (let i = 0; i < 3; i++) add(plus(now, i * 30), -(i < 2 ? third : sen(need - third * 2)), "New houses");
  add(addMonths(now, s.months), sen(s.houses * (s.capital + s.profit)), "New houses sold");
  add(now, s.loan, "New financing"); add(now, -s.withdraw, "Money taken out");
  for (let k = 1; k <= 12; k++) { add(addMonths(now, k), -s.instalment, "New financing: instalment"); add(addMonths(now, k), -s.overhead, "Extra running costs"); }
  return out.sort((a, b) => a.on.localeCompare(b.on));
}

export type Alert = { level: "bad" | "warn"; title: string; note: string; on?: string };
export function alerts(cash: NonNullable<ReturnType<typeof cashNow>>, list: Event[], held: number, r: Rules, now: string): Alert[] {
  const o = outlook(balances(cash.amount, list, now), r.reserve, now), out: Alert[] = [], free = sen(cash.amount - held), soon = plus(now, 30), due = sum(list.filter((e) => e.amount < 0 && !e.sale && e.on <= plus(now, 90)).map((e) => -e.amount));
  if (o.shortOn) out.push({ level: "bad", title: "Cash is forecast to run out", note: "On", on: o.shortOn });
  else if (r.reserve > 0 && o.underOn) out.push({ level: "warn", title: "Cash is forecast to drop below your reserve", note: "Starting", on: o.underOn });
  if (held > 0) out.push({ level: "warn", title: "Some of this cash belongs to an owner", note: "Do not spend it" });
  const late = new Map<string, Event[]>(); for (const e of list) if (e.certainty === "overdue") late.set(e.name, [...(late.get(e.name) ?? []), e]);
  for (const [name, l] of late) out.push({ level: "bad", title: `${l[0].amount > 0 ? "Not received yet" : "Not paid yet"}: ${name}`, note: l.length > 1 ? `${l.length} times, the first was due` : "Was due", on: l.map((e) => e.was!).sort()[0] });
  for (const e of list) {
    if (e.certainty === "overdue") continue;
    if (e.amount < 0 && !e.sale && -e.amount >= r.big && e.on <= soon) out.push({ level: "warn", title: `Large payment: ${e.name}`, note: "Due", on: e.on });
  }
  if (due > Math.max(0, free)) out.push({ level: "warn", title: "Payments in the next 90 days are more than the cash you can use", note: "Do not take on more until money arrives" });
  if (cash.age > 14) out.push({ level: "warn", title: "The bank balance is out of date", note: "Last entered", on: cash.check.on_date });
  return out;
}

/** Cash received that is still owed to house owners. */
export const heldForOwners = (list: House[], now: string) => sum(list.map((p) => position(p, now).heldForOwner));
export const missingPrice = (list: House[]) => list.filter((p) => p.status !== "Terjual" && !p.archived_at && p.target_price === null);
export const unpaid = (list: House[], now: string) => list.filter((p) => !p.closed_on && (p.status !== "Terjual" ? !p.archived_at && p.target_price !== null : position(p, now).toCome > 0));

/** Each balance given, beside what the records and the earlier forecast said for that day. */
export function past(f: Facts) {
  const list = [...f.checks].sort((a, b) => a.on_date.localeCompare(b.on_date)), all = moves(f);
  return list.map((c, i) => {
    const p = list[i - 1]; if (!p) return { ...c, records: null, gap: null, said: null, off: null };
    const records = sum([p.amount, ...all.filter((m) => after(p, m) && !after(c, m)).map((m) => m.amount)]), said = p.forecast?.[dayNo(c.on_date) - dayNo(p.on_date)] ?? null;
    return { ...c, records, gap: sen(c.amount - records), said, off: said === null ? null : sen(c.amount - said) };
  }).reverse();
}
export const buying = (list: House[]) => { const done = list.filter((p) => p.status === "Terjual" && money(p).profit !== null); return done.length ? { capital: sen(done.reduce((n, p) => n + money(p).capital, 0) / done.length), profit: sen(done.reduce((n, p) => n + money(p).profit!, 0) / done.length) } : null; };
