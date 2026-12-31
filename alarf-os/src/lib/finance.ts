/** Company income, costs and financing, and how each counts for tax. The tests run it directly, so imports name the file in full. */
import { money, recordedProfit, type Money } from "./calc.ts";

export type Tax = "full" | "half" | "check" | "asset" | "none";
export type Entry = { id: string; on_date: string; ledger: string; amount: number; tax: Tax | null; account: "Bank" | "Cash" | "Director"; party: string | null; reference: string | null; notes: string | null; receipt_path: string | null; receipt?: string; voided_at?: string | null; void_reason?: string | null };
type Ledger = { name: string; flow: "in" | "out"; tax: Tax | null; hint?: string };

export const LOAN = "Loan received", REPAY = "Loan repayment", INTEREST = "Loan interest or profit";
export const PUT_IN = "Owner's money put in", PAID_BACK = "Owner's money paid back", TAKEN = "Money taken by the director", PRIVATE = "Private or personal cost";
const cost = (name: string, tax: Tax = "full", hint?: string): Ledger => ({ name, flow: "out", tax, hint });
const move = (name: string, flow: "in" | "out", hint?: string): Ledger => ({ name, flow, tax: null, hint });

/** What can be chosen, in the order it is shown. `tax` is only the usual treatment: it can be changed on each entry. */
export const LEDGERS: [group: string, list: Ledger[]][] = [
  ["Income", [move("Commission income", "in"), move("Sales or invoice", "in", "Not for a flip house. Its profit is counted from the project"), move("Other income", "in")]],
  ["Expenses", [
    cost("Advertisement & promotion"), cost("Agent claim: mileage, toll & phone"), cost("Bank charges"), cost("Bonus & incentive", "full", "Leave out anything already on a payslip"),
    cost("Commission", "full", "If you paid an individual agent more than RM100,000 last year, 2% must be withheld and sent to LHDN, or the cost may be refused"),
    cost("Company set-up cost", "check", "Costs from before the business started usually do not count, with some exceptions"), cost("Customer who never paid (bad debt)", "check", "You need proof that you tried to collect"), cost("Donation", "check", "Only cash gifts to approved bodies count, up to 10% of the company's total income. Keep the official receipt"), cost("Electric, water & utility"), cost("Employer EPF, SOCSO & EIS", "full", "Payslips made in Staff are already counted. Use this only for pay without a payslip"), cost("Entertainment", "half", "Usually only half counts"), cost("Insurance", "full", "For the business, its property or its staff"), cost("Legal & professional fees", "check", "Depends on what the work was for"),
    cost("Licence, permit & membership", "check", "Renewals are treated differently from a first licence"), cost("Office upkeep & maintenance", "full", "Repairs count. Improvements and new fittings do not"), cost("Petrol, toll & parking", "full", "Business trips only"), cost("Printing, stationery & postage"), cost("Rental for premises"), cost("Salary, allowance & wages", "full", "Payslips made in Staff are already counted. Use this only for pay without a payslip"),
    cost("Accounting & audit"), cost("Secretary & tax filing fees", "full", "Counts up to RM15,000 a year for both together"), cost("Software subscription"), cost("Telephone & internet"), cost("Staff meals & events", "full", "Lunches, dinners and the annual dinner for your staff. If it was mainly for clients, use Entertainment"),
    cost("Yearly company trip in Malaysia", "full", "One yearly event with you, your staff and their immediate family"), cost("Staff reward trip: hotel & meals", "full", "Rewards for staff, in Malaysia or overseas"), cost("Staff reward trip: flights & transport", "check", "Travel for a staff holiday is usually refused, unless it is the yearly company trip in Malaysia"), cost("Agent reward trip", "full", "For sales agents who reached a target you set"), cost("Staff medical & welfare"), cost("Staff training"), cost("Stamp duty", "check", "Depends on what was stamped"), cost("Transport & customs duty"), cost("Travelling", "full", "Business trips only"),
    cost("Zakat", "check", "Zakat paid by the company counts up to 2.5% of its total income. Keep the official receipt"), cost("Fine or penalty", "none"), cost(PRIVATE, "none", "Something of yours that the company paid for. You owe it back"), cost("Other expense", "check"),
  ]],
  ["Financing", [
    move(LOAN, "in", "The full amount borrowed. Not income"), move(REPAY, "out", "The part that pays back the loan. Not a cost"), cost(INTEREST, "full", "Counts when the loan was used for the business"),
    move(PUT_IN, "in", "The company owes this back to you"), move(PAID_BACK, "out"), move(TAKEN, "out", "Not salary and not a cost. You owe it back to the company"), move("Share capital", "in"),
  ]],
  ["Assets and deposits", [cost("Equipment, computer & furniture", "asset", "Items of up to RM2,000 each can usually be claimed in full in the first year"), cost("Vehicle", "asset"), move("Deposit paid", "out"), move("Deposit returned", "in")]],
  ["Income tax", [cost("Income tax or CP204 instalment", "none")]],
];
const BY = new Map(LEDGERS.flatMap(([group, list]) => list.map((l) => [l.name, { ...l, group }] as const)));
export const ledger = (name: string) => BY.get(name) ?? { name, group: "Expenses", flow: "out" as const, tax: "check" as Tax };

export const TAX: Record<Tax, { name: string; text: string }> = {
  full: { name: "Can deduct", text: "Counts in full when it was spent only to run the business." },
  half: { name: "Can deduct half", text: "Half of the amount counts." },
  check: { name: "Ask your accountant", text: "It depends on the details, so it is left out of the estimate." },
  asset: { name: "Claimed over several years", text: "Not deducted at once. Your accountant claims it as capital allowance." },
  none: { name: "Cannot deduct", text: "Never lowers the tax." },
};
/** Yearly limits on costs that otherwise count in full. */
const LIMIT: Record<string, number> = { "Secretary & tax filing fees": 15000 };

/** Reliefs beyond ordinary costs, checked in December 2026. Budgets change these, so each says until when. */
export const RELIEFS: [name: string, text: string][] = [
  ["Lower tax rate for small companies", "15% on the first RM150,000 of taxable profit, 17% up to RM600,000, then 24%, for 2026. Paid-up capital must be RM2.5 million or less and yearly sales RM50 million or less, with limits on foreign ownership. Ask about the rates for 2027, as Budget 2027 may change them."],
  ["Zakat paid by the company", "Deducted from income, up to 2.5% of the company's total income."],
  ["Donations to approved bodies", "Deducted up to 10% of the company's total income. Cash only, with an official receipt."],
  ["Small items of up to RM2,000 each", "Tools, phones and furniture can be claimed in full in the first year. The RM20,000 yearly limit does not apply to small and medium companies."],
  ["Hiring people aged 60 and above", "Extra deduction on their pay, until 2030. Former prisoners and people recovering from addiction are included."],
  ["AI training for staff", "An extra 50% deduction for small companies on recognised courses. Apply through TalentCorp by 31 December 2027."],
  ["Training for disabled people or care workers", "Double deduction for sponsoring recognised training, for 2026 and 2027."],
  ["Scholarships", "Double deduction for sponsoring students, including technical and vocational courses, until 2030."],
];
export const SHARE: Record<Tax, number> = { full: 1, half: 0.5, check: 0, asset: 0, none: 0 };

/** A financial year is named after the year it ends in, so October 2026 to September 2027 is 2027. */
export const yearOf = (iso: string, start: number) => Number(iso.slice(0, 4)) + (start > 1 && Number(iso.slice(5, 7)) >= start ? 1 : 0);
export function range(year: number, start: number) {
  const first = start > 1 ? year - 1 : year, two = (n: number) => String(n).padStart(2, "0"), last = start > 1 ? start - 1 : 12;
  return { from: `${first}-${two(start)}-01`, to: `${year}-${two(last)}-${new Date(Date.UTC(year, last, 0)).getUTCDate()}` };
}

const sum = (list: number[]) => list.reduce((n, v) => n + Math.round(v * 100), 0) / 100;
type House = Money & { sold_date: string | null };
type Slip = { month: string; gross: number; employer: { amount: number }[]; voided_at: string | null };

export function book(entries: Entry[], houses: House[], slips: Slip[], year: number, start: number) {
  const { from, to } = range(year, start), inside = (d: string | null) => d !== null && d >= from && d <= to;
  const shown = entries.filter((e) => inside(e.on_date)), list = shown.filter((e) => !e.voided_at), of = (flow: "in" | "out") => sum(list.filter((e) => e.account !== "Director" && ledger(e.ledger).flow === flow).map((e) => e.amount));
  const sold = houses.filter((h) => h.status === "Terjual" && inside(h.sold_date)), paid = slips.filter((s) => !s.voided_at && inside(s.month));
  const profit = sum(sold.map((h) => recordedProfit(h) ?? 0)), expected = sum(sold.map((h) => money(h).outstanding)), income = sum(list.filter((e) => ledger(e.ledger).group === "Income").map((e) => e.amount)), salaries = sum(paid.flatMap((s) => [s.gross, ...s.employer.map((l) => l.amount)]));
  const costs = (Object.keys(TAX) as Tax[]).map((tax) => {
    const mine = list.filter((e) => e.tax === tax), usual = [...BY.values()].filter((l) => l.tax === tax).map((l) => l.name);
    const rows = [...new Set([...usual, ...mine.map((e) => e.ledger)])].map((name) => ({ name, total: sum(mine.filter((e) => e.ledger === name).map((e) => e.amount)) })), usable = rows.map((r) => Math.min(r.total, LIMIT[r.name] ?? Infinity));
    const total = sum(rows.map((r) => r.total));
    return { tax, rows, total, counts: sum([sum(usable) * SHARE[tax]]) };
  });
  const deduct = sum(costs.map((c) => c.counts));
  return { from, to, expected, list: shown, in: of("in"), out: of("out"), profit, sold: sold.length, income, salaries, costs, deduct, taxable: sum([profit, income, -salaries, -deduct]), waiting: sum(houses.filter((h) => h.status !== "Terjual").map((h) => h.spent)) };
}

/** Every lender with what is still owed, over all years. Names that differ only in capitals or spaces are one lender. */
export function loans(entries: Entry[]) {
  const by = new Map<string, { name: string; borrowed: number; repaid: number; interest: number; last: string }>();
  for (const e of entries.filter((x) => !x.voided_at).sort((a, b) => a.on_date.localeCompare(b.on_date))) {
    const k = e.ledger === LOAN ? "borrowed" : e.ledger === REPAY ? "repaid" : e.ledger === INTEREST ? "interest" : null;
    if (!k) continue;
    const name = (e.party ?? "").trim().replace(/\s+/g, " ") || "Lender not named", key = name.toLowerCase(), l = by.get(key) ?? { name, borrowed: 0, repaid: 0, interest: 0, last: "" };
    l[k] = sum([l[k], e.amount]); l.last = e.on_date; by.set(key, l);
  }
  return [...by.values()].map((l) => ({ ...l, left: sum([l.borrowed, -l.repaid]) })).sort((a, b) => b.left - a.left);
}

/** Money between the company and its director, over all years. `owed` above zero: the company owes the director. Below zero: the director owes the company. */
export function director(entries: Entry[]) {
  const effect = (e: Entry) => (e.ledger === PUT_IN || (e.account === "Director" && ledger(e.ledger).flow === "out") ? 1 : [PAID_BACK, TAKEN, PRIVATE].includes(e.ledger) ? -1 : 0);
  const rows = entries.filter((e) => !e.voided_at && effect(e)).sort((a, b) => a.on_date.localeCompare(b.on_date)).map((e) => ({ id: e.id, on: e.on_date, name: e.account === "Director" ? `${e.ledger}, paid by you` : e.ledger, note: e.notes ?? e.party, amount: sum([e.amount * effect(e)]) }));
  const of = (f: (e: Entry) => boolean) => sum(entries.filter((e) => !e.voided_at && effect(e) && f(e)).map((e) => e.amount));
  return { rows: rows.reverse(), owed: sum(rows.map((r) => r.amount)), putIn: of((e) => e.ledger === PUT_IN), paidFor: of((e) => e.account === "Director"), paidBack: of((e) => e.ledger === PAID_BACK), taken: of((e) => e.ledger === TAKEN), personal: of((e) => e.ledger === PRIVATE) };
}
