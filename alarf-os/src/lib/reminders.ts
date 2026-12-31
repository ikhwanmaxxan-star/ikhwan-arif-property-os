/** Records still to be keyed in. The tests run it directly, so imports name the file in full. */
import { day, rm } from "./calc.ts";
import { isOpen, nextOn, plus } from "./cash.ts";
import { calendar, dueText, expiring, nudge, type Company } from "./compliance.ts";
import { loans, type Entry } from "./finance.ts";
import { monthName, monthsBack } from "./payslip.ts";
import { count, en } from "./words.ts";

export type ReminderData = {
  phone: string | null; backup?: string | null; today: boolean;
  projects: { id: string; no: number; name: string }[];
  expenses: { id: string; project_id: string; no: number; category: string; spent_on: string; amount: number }[];
  entries: { id: string; ledger: string; on_date: string; amount: number }[];
  loans: { ledger: string; on_date: string; amount: number; party: string | null }[];
  staff: { name: string; since: string; months: string[] }[];
  tasks?: { title: string; due_on: string; project_id: string; no: number }[];
  company?: Company | null;
  plans?: Parameters<typeof isOpen>[0][];
};
/** `quiet` shows in the app but stays out of tonight's phone message. */
export type Reminder = { title: string; note: string; href: string; quiet?: boolean; receipt?: { table: "expenses" | "entries"; id: string } };
export type Group = { name: string; one: string; many: string; items: Reminder[] };

const days = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 864e5;

export function reminders(d: ReminderData, now: string): Group[] {
  const [thisMonth, last] = monthsBack(now, 2), due = Number(now.slice(8, 10)) >= 25 ? [last, thisMonth] : [last];
  const all: Group[] = [
    { name: "Tasks due", one: "task due", many: "tasks due", items: (d.tasks ?? []).map((t) => ({ title: t.title, note: `Project ${t.no} · ${t.due_on < now ? "Was due" : "Due"} ${day(t.due_on)}`, href: `/projek/${t.project_id}?tab=tugas` })) },
    { name: "Company dates", one: "company date", many: "company dates", items: !d.company ? [] : [
      ...calendar(d.company, now).filter((i) => i.state === "late" || i.state === "soon").map((i) => ({ title: i.name, note: `${dueText(i.left)} · ${day(i.due)}`, href: "/syarikat", quiet: !nudge(i.left) })),
      ...expiring(d.company, now).map((f) => ({ title: `${f.kind}: ${f.name}`, note: `${f.left < 0 ? "Ran out" : "Runs out"} ${day(f.expires_on)}`, href: "/syarikat?lihat=fail", quiet: !nudge(f.left) })),
    ] },
    { name: "Planned payments", one: "planned payment", many: "planned payments", items: (d.plans ?? []).filter((p) => isOpen(p) && nextOn(p) <= plus(now, 3)).sort((a, b) => nextOn(a).localeCompare(nextOn(b))).map((p) => ({ title: `${p.title}, ${rm(p.amount)}`, note: `${p.flow === "in" ? "Money in" : "Money out"} · ${nextOn(p) < now ? "Was due" : "Due"} ${day(nextOn(p))}`, href: "/kewangan/tunai?lihat=rancang" })) },
    { name: "Receipts to attach", one: "receipt", many: "receipts", items: [
      ...d.expenses.map((e) => ({ title: `${en(e.category)}, ${rm(e.amount)}`, note: `Project ${e.no} · ${day(e.spent_on)}`, href: `/projek/${e.project_id}?tab=belanja`, receipt: { table: "expenses" as const, id: e.id } })),
      ...d.entries.map((e) => ({ title: `${e.ledger}, ${rm(e.amount)}`, note: `Finance · ${day(e.on_date)}`, href: "/kewangan", receipt: { table: "entries" as const, id: e.id } })),
    ] },
    { name: "Loan instalments", one: "loan instalment", many: "loan instalments", items: loans(d.loans as Entry[]).filter((l) => l.left > 0 && l.repaid > 0).flatMap((l) => {
      const paid = d.loans.filter((e) => e.ledger === "Loan repayment" && (e.party ?? "").trim().replace(/\s+/g, " ").toLowerCase() === l.name.toLowerCase()).map((e) => e.on_date).sort().at(-1);
      return paid && days(paid, now) > 31 ? [{ title: l.name, note: `Last instalment recorded on ${day(paid)}`, href: "/kewangan" }] : [];
    }) },
    { name: "Payslips to make", one: "payslip", many: "payslips", items: d.staff.flatMap((s) => due.filter((m) => s.since.slice(0, 7) <= m.slice(0, 7) && !s.months.some((x) => x.slice(0, 7) === m.slice(0, 7))).map((m) => ({ title: s.name, note: monthName(m), href: "/staf" }))) },
    { name: "Backup", one: "backup", many: "backups", items: d.backup === undefined || (d.backup && days(d.backup.slice(0, 10), now) <= 7) ? [] : [{ title: "Make a full backup", note: d.backup ? `Last one on ${day(d.backup.slice(0, 10))}` : "None made yet", href: "/tetapan" }] },
    { name: "Details to fill in", one: "detail", many: "details", items: [
      ...d.projects.map((p) => ({ title: `Target price of Project ${p.no}`, note: p.name, href: `/projek/${p.id}/edit` })),
      ...(d.company === undefined || d.company?.incorporated_on ? [] : [{ title: "The date Al-Arf was registered", note: "Sets up the company calendar", href: "/syarikat" }]),
      ...(d.phone ? [] : [{ title: "Your phone number", note: "Without it, sale pages have no WhatsApp button", href: "/tetapan" }]),
    ] },
  ];
  return all.filter((g) => g.items.length);
}

/** The words of the nightly message, or null on a night with nothing to say. It carries no amounts or names, as it shows on a locked phone. */
export function message(d: ReminderData, now: string) {
  const groups = reminders(d, now).map((g) => ({ ...g, items: g.items.filter((i) => !i.quiet) })).filter((g) => g.items.length), list = groups.map((g) => count(g.items.length, g.one, g.many)).join(", ");
  if (!list && d.today) return null;
  const ask = "Any spending today? Key it in before you forget.";
  return { title: d.today ? "Records to complete" : "Nothing recorded today", body: d.today ? `Still to key in: ${list}.` : list ? `${ask} Also waiting: ${list}.` : ask, count: groups.reduce((n, g) => n + g.items.length, 0) };
}
