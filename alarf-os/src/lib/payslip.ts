/** Payslip numbers, months and sums. The tests run it directly, so imports name the file in full. */
import { en } from "./words.ts";

export type Line = { label: string; amount: number };
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const ps = (no: number) => `PS-${String(no).padStart(4, "0")}`;
export const monthName = (iso: string) => `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;
/** The first day of a month, and of the ones before it, newest first. */
export function monthsBack(from: string, count: number) {
  const n = Number(from.slice(0, 4)) * 12 + Number(from.slice(5, 7)) - 1;
  return Array.from({ length: count }, (_, i) => `${Math.floor((n - i) / 12)}-${String(((n - i) % 12) + 1).padStart(2, "0")}-01`);
}
/** Lines offered on a new payslip. `varies` ones start empty every month. */
export const EARNINGS = [{ label: "Allowance" }, { label: "Commission", varies: true }, { label: "Overtime", varies: true }];
export const DEDUCTIONS = [{ label: "EPF (KWSP)" }, { label: "SOCSO (PERKESO)" }, { label: "EIS (SIP)" }, { label: "PCB (income tax)" }];
export const EMPLOYER = [{ label: "Employer EPF" }, { label: "Employer SOCSO" }, { label: "Employer EIS" }];

/** The lines to start from: the usual ones, with last month's amounts where they tend to repeat, then any others from last month. */
export function startLines(usual: { label: string; varies?: boolean }[], before: Line[] = []) {
  const last = before.map((l) => ({ ...l, label: en(l.label) }));
  const amount = (label: string) => { const l = last.find((x) => x.label === label); return l ? String(l.amount) : ""; };
  return [...usual.map((u) => ({ label: u.label, amount: u.varies ? "" : amount(u.label) })), ...last.filter((l) => !usual.some((u) => u.label === l.label)).map((l) => ({ label: l.label, amount: "" }))];
}
export function pay(basic: number, earnings: Line[], deductions: Line[]) {
  const sen = (list: Line[]) => list.reduce((n, l) => n + Math.round(l.amount * 100), 0), gross = Math.round(basic * 100) + sen(earnings), out = sen(deductions);
  return { gross: gross / 100, deducted: out / 100, net: (gross - out) / 100 };
}
