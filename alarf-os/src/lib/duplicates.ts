/** Finds costs that may have been recorded twice. It only points them out: nothing is ever left out or removed without the owner's decision. */
import { POLICY, RENO, day, dayNo } from "./calc.ts";
import { INTEREST, type Entry } from "./finance.ts";
import type { Expense } from "./types";
import { en } from "./words.ts";

/** Expense categories and Finance ledgers that can stand for the same cost. */
const KINDS: [name: string, categories: string[], ledgers: string[]][] = [
  ["loan interest", ["Faedah loan"], [INTEREST]],
  ["agent commission", ["Komisen ejen"], ["Commission", "Agent claim: mileage, toll & phone", "Agent reward trip"]],
  ["advertising", ["Pengiklanan"], ["Advertisement & promotion"]],
  ["legal fees", ["Guaman"], ["Legal & professional fees"]],
  ["tax or stamp duty", ["Cukai", "Duti setem"], ["Stamp duty", "Income tax or CP204 instalment"]],
  ["renovation", RENO, ["Office upkeep & maintenance", "Equipment, computer & furniture"]],
  ["bills", ["Bil & penyelenggaraan"], ["Electric, water & utility", "Office upkeep & maintenance"]],
];
export const sharedLedger = (name: string) => KINDS.find(([, , l]) => l.includes(name))?.[0] ?? null;
export type Item = { id: string; amount: number; on: string; party: string; name: string; where: string; href: string; kind: string; project: string | null };
export type Pair = { a: Item; b: Item; why: string };
type Row = { voided_at?: string | null };
const tidy = (s: string | null) => (s ?? "").trim().replace(/\s+/g, " ").toLowerCase();

export const fromExpense = (e: Pick<Expense, "id" | "amount" | "spent_on" | "paid_to" | "category" | "project_id">, no?: number): Item => ({ id: e.id, amount: e.amount, on: e.spent_on, party: tidy(e.paid_to), name: en(e.category), where: no ? `Project ${no}` : "A project", href: `/projek/${e.project_id}?tab=belanja`, kind: e.category, project: e.project_id });
export const fromEntry = (e: Pick<Entry, "id" | "amount" | "on_date" | "party" | "ledger">): Item => ({ id: e.id, amount: e.amount, on: e.on_date, party: tidy(e.party), name: e.ledger, where: "Finance", href: `/kewangan?tahun=${e.on_date.slice(0, 4)}`, kind: e.ledger, project: null });
export const pairKey = (a: string, b: string) => [a, b].sort().join("|");
const near = (a: Item, b: Item) => Math.abs(dayNo(a.on) - dayNo(b.on));

/** Why a project expense and a Finance entry look like one payment, or null when they do not. */
export function alike(x: Item, y: Item) {
  if (x.amount !== y.amount || near(x, y) > POLICY.duplicateDays) return null;
  const kind = KINDS.find(([, c, l]) => c.includes(x.kind) && l.includes(y.kind)), party = x.party !== "" && x.party === y.party;
  return kind ? `Both are ${kind[0]} of the same amount${party ? ", paid to the same name" : ""}` : party ? "Same amount, paid to the same name" : null;
}

export function duplicates(expenses: (Pick<Expense, "id" | "amount" | "spent_on" | "paid_to" | "category" | "project_id" | "refund"> & Row)[], entries: Entry[], reviewed: Set<string>, no: (project: string) => number | undefined): Pair[] {
  const costs = expenses.filter((e) => !e.voided_at && !e.refund).map((e) => fromExpense(e, no(e.project_id))), books = entries.filter((e) => !e.voided_at && e.tax !== null).map(fromEntry), out: Pair[] = [];
  const by = new Map<number, Item[]>(); for (const c of costs) by.set(c.amount, [...(by.get(c.amount) ?? []), c].slice(-500));
  // Each Finance entry is held against the closest expense only, so one payment never shows up many times.
  for (const b of books) {
    const best = (by.get(b.amount) ?? []).filter((a) => alike(a, b) && !reviewed.has(pairKey(a.id, b.id))).sort((p, q) => near(p, b) - near(q, b) || p.id.localeCompare(q.id))[0];
    if (best) out.push({ a: best, b, why: alike(best, b)! });
  }
  // The same thing keyed in twice in one place: same day, kind, amount and name.
  const same = new Map<string, Item[]>(); for (const x of [...costs, ...books]) { const k = [x.project, x.on, x.kind, x.amount, x.party].join("|"), l = same.get(k); if (l) l.push(x); else same.set(k, [x]); }
  for (const list of same.values()) list.sort((p, q) => p.id.localeCompare(q.id)).slice(1).forEach((b, i) => { if (!reviewed.has(pairKey(list[i].id, b.id))) out.push({ a: list[i], b, why: "Recorded twice in the same place, with the same date, amount and name" }); });
  return out.sort((p, q) => q.a.amount - p.a.amount);
}
export const pairText = (i: Item) => `${i.where} · ${i.name} · ${day(i.on)}`;
