/** The company's legal dates, worked out from its registration date and financial year. The tests run it directly, so imports name the file in full.
 *  Rules checked in December 2026 against SSM and LHDN documents: see docs/COMPANY_COMPLIANCE.md. */
import { dayNo } from "./calc.ts";
import { range } from "./finance.ts";
import { monthName } from "./payslip.ts";

/** One date that was acted on. `title` is only on dates the owner added. `due_on` replaces the usual date, for an extension. */
export type Filing = { key: string; title: string | null; due_on: string | null; done_on: string | null; skipped: boolean; reference: string | null; notes: string | null; receipt_path?: string | null; receipt?: string };
export type CompanyFile = { id: string; kind: string; name: string; path: string; number: string | null; expires_on: string | null; replaced: boolean; notes: string | null; created_at: string; src?: string };
export type Company = {
  incorporated_on: string | null; from: string | null; fy_start: number; cp204: boolean;
  /** Months with a payslip, and since when someone on the staff list has worked. */
  wages: string[]; staff_since: string | null;
  filings: Filing[]; files: Pick<CompanyFile, "id" | "kind" | "name" | "expires_on">[];
};
export type State = "late" | "soon" | "later" | "before" | "done" | "skipped";
export type Item = { key: string; name: string; to: string; text: string; due: string; usual: string | null; left: number; state: State; filing?: Filing };
type Rule = Pick<Item, "key" | "name" | "to" | "text"> & { due: string; monthly?: boolean };

export const FILE_KINDS = ["SSM certificate", "Constitution", "Director's resolution", "Shares and shareholders", "Licence or permit", "Insurance", "Tax letter", "Bank letter", "Agreement", "Other"];
export const SOON = 30, MONTHLY_SOON = 10, MONTHLY_AHEAD = 45, EXPIRY = 60;

const iso = (n: number) => new Date(n * 864e5).toISOString().slice(0, 10);
export const plus = (d: string, days: number) => iso(dayNo(d) + days);
/** The last day of the month that is `n` months after the month of `d`. A financial year always ends on a month's last day, so this is "within n months". */
const monthsAfter = (d: string, n: number) => new Date(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) + n, 0)).toISOString().slice(0, 10);
const years = (a: string, b: string) => { const out: number[] = []; for (let y = Number(a.slice(0, 4)) - 1; y <= Number(b.slice(0, 4)) + 1; y++) out.push(y); return out; };
/** The same day in another year. 29 February becomes the 28th, never a later day. */
const anniversary = (d: string, y: number) => (d.slice(5) === "02-29" ? monthsAfter(`${y}-02-01`, 0) : `${y}-${d.slice(5)}`);

function rules(c: Company, to: string): Rule[] {
  const born = c.incorporated_on; if (!born) return [];
  const out: Rule[] = [], touched = new Set(c.filings.map((f) => f.key)), done = (key: string) => c.filings.find((f) => f.key === key && !f.skipped)?.done_on;
  for (const y of years(born, to)) {
    if (y > Number(born.slice(0, 4))) out.push({ key: `annual-return:${y}`, name: `Annual return ${y}`, to: "SSM", text: "Within 30 days of the company's registration anniversary. It also confirms the beneficial owner. Usually filed by your company secretary.", due: plus(anniversary(born, y), 30) });
    const fy = range(y, c.fy_start), label = `year ending ${monthName(fy.to)}`;
    if (fy.to > born) {
      const sent = done(`accounts:${y}`);
      out.push({ key: `accounts:${y}`, name: `Financial statements to shareholders, ${label}`, to: "Shareholders", text: "Within 6 months of the financial year end. Ask whether the company can skip the audit.", due: monthsAfter(fy.to, 6) });
      out.push({ key: `accounts-ssm:${y}`, name: `Financial statements to SSM, ${label}`, to: "SSM", text: sent ? "Within 30 days after they were sent to shareholders." : "Within 30 days after they are sent to shareholders. This is the latest date, and moves earlier once you mark them as sent.", due: plus(sent ?? monthsAfter(fy.to, 6), 30) });
      out.push({ key: `form-c:${y}`, name: `Company tax return (Form C), ${label}`, to: "LHDN", text: "Within 7 months of the financial year end. Any tax left is paid by the same date.", due: monthsAfter(fy.to, 7) });
    }
    if (fy.from > born) out.push({ key: `cp204:${y}`, name: `Tax estimate (CP204), ${label}`, to: "LHDN", text: "At least 30 days before the financial year starts. Some small new companies are excused at first, so ask your tax agent.", due: plus(fy.from, -30) });
    if (y >= Number(born.slice(0, 4))) {
      out.push({ key: `form-e:${y}`, name: `Employer return (Form E) for ${y}`, to: "LHDN", text: "By 31 March for the year before. LHDN has often given extra time for e-Filing. Ask whether it is needed if the company had no staff.", due: `${y + 1}-03-31` });
      if (c.wages.some((m) => m.slice(0, 4) === String(y))) out.push({ key: `form-ea:${y}`, name: `Pay statements (Form EA) for ${y}`, to: "Your staff", text: "Give each person their statement by the end of February.", due: monthsAfter(`${y + 1}-02-01`, 0) });
    }
  }
  for (let m = `${born.slice(0, 7)}-01`; m <= to; m = plus(monthsAfter(m, 0), 1)) {
    const next = plus(monthsAfter(m, 0), 1), paid = c.wages.some((w) => w.slice(0, 7) === m.slice(0, 7)) || (c.staff_since !== null && c.staff_since < next) || touched.has(`payroll:${m.slice(0, 7)}`);
    if (paid) out.push({ key: `payroll:${m.slice(0, 7)}`, name: `EPF, SOCSO, EIS and PCB for ${monthName(m)}`, to: "KWSP, PERKESO, LHDN", text: "By the 15th of the next month. If that is a weekend or holiday, pay on the working day before.", due: `${next.slice(0, 8)}15`, monthly: true });
    if (c.cp204 || touched.has(`cp204-pay:${m.slice(0, 7)}`)) out.push({ key: `cp204-pay:${m.slice(0, 7)}`, name: `Tax instalment, ${monthName(m)}`, to: "LHDN", text: "By the 15th. A late instalment costs 10% more. Record the payment in Finance too.", due: `${m.slice(0, 8)}15`, monthly: true });
  }
  return out;
}

/** Every date to act on: a year ahead (45 days for monthly ones), everything missed since the calendar started, and a look back over the year before it started. Anything already acted on stays, however old. */
export function calendar(c: Company, now: string): Item[] {
  const start = c.from ?? now, back = plus(start, -365), to = plus(now, 365), of = new Map(c.filings.map((f) => [f.key, f]));
  const item = (r: Rule, f?: Filing): Item => {
    const due = f?.due_on ?? r.due, left = dayNo(due) - dayNo(now);
    const state: State = f?.done_on ? "done" : f?.skipped ? "skipped" : due < start ? "before" : left < 0 ? "late" : left <= (r.monthly ? MONTHLY_SOON : SOON) ? "soon" : "later";
    return { key: r.key, name: r.name, to: r.to, text: r.text, due, usual: f?.due_on && f.title === null && f.due_on !== r.due ? r.due : null, left, state, filing: f };
  };
  const own = c.filings.filter((f) => f.title !== null).map((f) => ({ ...item({ key: f.key, name: f.title!, to: "Added by you", text: f.notes ?? "", due: f.due_on! }, f) })).map((i) => (i.state === "before" ? { ...i, state: "late" as const } : i));
  const legal = rules(c, to).filter((r) => of.has(r.key) || (r.due >= (r.monthly ? start : back) && r.due <= (r.monthly ? plus(now, MONTHLY_AHEAD) : to))).map((r) => item(r, of.get(r.key)));
  return [...legal, ...own].sort((a, b) => a.due.localeCompare(b.due) || a.name.localeCompare(b.name));
}

/** Papers that have run out or soon will. */
export const expiring = (c: Pick<Company, "files">, now: string) => c.files.filter((f) => f.expires_on !== null && dayNo(f.expires_on) - dayNo(now) <= EXPIRY).map((f) => ({ ...f, left: dayNo(f.expires_on!) - dayNo(now) })).sort((a, b) => a.left - b.left);

/** The phone is told on these days before a date, then every night once it is late. The bell in the app shows it throughout. */
export const nudge = (left: number) => left <= 0 || [1, 2, 3, 7, 14, 30, 60].includes(left);
export const dueText = (left: number) => (left < 0 ? `${-left} ${left === -1 ? "day" : "days"} late` : left === 0 ? "Due today" : `${left} ${left === 1 ? "day" : "days"} left`);
