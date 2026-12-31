import type { SheetData } from "write-excel-file/universal-single-thread";
import { budget, daysToSell, money, totals } from "./calc.ts";
import { PROFIT_NAME, position } from "./returns.ts";
import type { Activity, Task, Doc, Expense, Media, Owner, Payslip, Project, SaleMoney, Settings, Staff, Voucher } from "./types";
import { monthName, ps, type Line } from "./payslip.ts";
import { isOpen, nextOn, type Check, type Plan } from "./cash.ts";
import { calendar, type Company, type CompanyFile } from "./compliance.ts";
import { TAX, ledger, yearOf, type Entry } from "./finance.ts";
import { en } from "./words.ts";
import { pv } from "./voucher.ts";
import { history, when } from "./property.ts";

type Kind = "text" | "rm" | "date" | "count" | "pct";
type Col<T> = [title: string, width: number, kind: Kind, value: (x: T) => string | number | null | undefined];
const HEAD = { fontWeight: "bold", backgroundColor: "#232726", textColor: "#F5F2EC", wrap: true, alignVertical: "center" } as const;

/** Text stays text, so a phone number keeps its zero and nothing typed in the app can run as a formula. */
function cell(v: string | number | null | undefined, kind: Kind) {
  if (v === null || v === undefined || v === "") return null;
  if (kind === "rm") return { value: Number(v), type: Number, format: "#,##0.00" };
  if (kind === "pct") return { value: Number(v) / 100, type: Number, format: "0.0%" };
  if (kind === "count") return { value: Number(v), type: Number, format: "0" };
  if (kind === "date") return { value: new Date(`${String(v).slice(0, 10)}T00:00:00Z`), type: Date, format: "dd/mm/yyyy" };
  return { value: String(v), type: String, format: "@", wrap: true, alignVertical: "top" as const };
}
function table<T>(sheet: string, cols: Col<T>[], rows: T[]) {
  return {
    sheet, stickyRowsCount: 1, orientation: "landscape" as const, ...(rows.length ? { autoFilter: { from: { row: 1, column: 1 }, to: { row: rows.length + 1, column: cols.length } } } : {}), columns: cols.map(([, width]) => ({ width })),
    data: [cols.map(([value]) => ({ value, type: String, ...HEAD })), ...rows.map((r) => cols.map(([, , kind, get]) => cell(get(r), kind)))] as SheetData,
  };
}

export type Records = { settings: Settings; projects: Project[]; expenses: Expense[]; owners: Owner[]; media: Media[]; docs: Doc[]; vouchers: Voucher[]; staff: Staff[]; payslips: Payslip[]; entries: Entry[]; sale: SaleMoney[]; tasks: Task[]; activity: Activity[]; company?: Company | null; papers?: CompanyFile[]; checks?: Check[]; plans?: Plan[]; on: string };
const STATE = { late: "Late", soon: "Due soon", later: "Coming up", before: "To check", done: "Done", skipped: "Not needed" };
const lines = (list: Line[]) => list.map((l) => `${en(l.label)}: ${l.amount.toFixed(2)}`).join("; ");

/** Every record in the app, one sheet for each kind. Photos and files themselves are not in it. */
export function workbook({ settings: s, projects, expenses, owners, media, docs, vouchers, staff, payslips, entries, sale, tasks, activity, company, papers = [], checks = [], plans = [], on }: Records) {
  const at = new Map(projects.map((p) => [p.id, position(p, on)])), x = (p: Project) => at.get(p.id)!, t = totals(projects), list = [...projects].sort((a, b) => a.no - b.no), of = new Map(projects.map((p) => [p.id, p]));
  const no = (x: { project_id: string }) => of.get(x.project_id)?.no, name = (x: { project_id: string }) => of.get(x.project_id)?.name;
  const facts: [string, string | number | null, Kind][] = [
    ["Company", s.company, "text"], ["SSM no.", s.ssm, "text"], ["Address", s.address, "text"], ["Phone", s.phone, "text"], ["Social media account", s.handle, "text"], ["Bank", s.bank_name, "text"], ["Bank account no.", s.bank_account, "text"], ["Date of this file", on, "date"],
    ["Sold projects", t.sold, "count"], ["Unsold projects", t.open, "count"], ["Profit received (RM)", t.received, "rm"], ["Profit not received yet (RM)", t.pending, "rm"], ["Capital in use (RM)", t.active, "rm"], ["Average ROI", t.roi, "pct"], ["Average time to sell (days)", t.days, "count"],
  ];
  const files = [...media.filter((m) => m.kind === "video").map((m) => ({ project_id: m.project_id, kind: "Video", name: m.url ?? m.caption })), ...docs.map((d) => ({ project_id: d.project_id, kind: en(d.kind), name: d.name }))].sort((a, b) => (no(a) ?? 0) - (no(b) ?? 0));
  return [
    { sheet: "Summary", columns: [{ width: 28 }, { width: 48 }], data: facts.map(([k, v, kind]) => { const c = cell(v, kind); return [{ value: k, type: String, fontWeight: "bold", alignVertical: "top" }, c && { ...c, align: "left" }]; }) as SheetData },
    table<Project>("Projects", [
      ["No.", 6, "count", (p) => p.no], ["Project", 34, "text", (p) => p.name], ["Area", 16, "text", (p) => p.area], ["Address", 34, "text", (p) => p.address], ["House type", 18, "text", (p) => p.property_type && en(p.property_type)], ["Status", 13, "text", (p) => en(p.status)], ["Owner", 24, "text", (p) => p.owner_name], ["Responsible person", 22, "text", (p) => p.responsible_name],
      ["Owner's net price (RM)", 16, "rm", (p) => p.deal_price], ["Total spent / capital (RM)", 16, "rm", (p) => money(p).capital], ["Paid early to the owner, taken off the net price (RM)", 20, "rm", (p) => p.advance], ["Lowest sale price without a loss (RM)", 18, "rm", (p) => money(p).floor],
      ["Target price (RM)", 16, "rm", (p) => p.target_price], ["Sale price (RM)", 16, "rm", (p) => p.sale_price], ["Actual profit (RM)", 16, "rm", (p) => (p.status === "Terjual" ? money(p).profit : null)], ["Actual ROI", 10, "pct", (p) => (p.status === "Terjual" ? money(p).roi : null)], ["Estimated profit (RM)", 16, "rm", (p) => (p.status === "Terjual" ? null : money(p).profit)],
      ["Renovation budget (RM)", 16, "rm", (p) => p.reno_budget], ["Renovation spending (RM)", 16, "rm", (p) => p.reno_spent], ["Renovation budget left (RM)", 16, "rm", (p) => budget(p)?.left],
      ["Expected agent fees (RM)", 16, "rm", (p) => p.agent_fee], ["Expected lawyer fees, S&P (RM)", 16, "rm", (p) => p.snp_fee], ["Expected lawyer fees, agreement and PA (RM)", 20, "rm", (p) => p.mutual_fee], ["Outstanding costs, not paid yet (RM)", 16, "rm", (p) => money(p).outstanding],
      ["Profit stage", 20, "text", (p) => PROFIT_NAME[x(p).stage]], ["Total project cost (RM)", 16, "rm", (p) => x(p).totalCost], ["Al-Arf capital needed in total (RM)", 16, "rm", (p) => x(p).capitalNeeded], ["ROI on total project cost", 12, "pct", (p) => x(p).returnOnCost], ["Profit margin", 10, "pct", (p) => x(p).margin], ["Simple annualised return", 12, "pct", (p) => x(p).annualised], ["Average profit per month (RM)", 16, "rm", (p) => x(p).perMonth],
      ["Cash received (RM)", 16, "rm", (p) => x(p).received], ["Still to come from the buyer (RM)", 16, "rm", (p) => x(p).toCome], ["Paid to the owner from the sale (RM)", 16, "rm", (p) => x(p).settled], ["Still owed to the owner (RM)", 16, "rm", (p) => x(p).ownerDue], ["Closed on", 12, "date", (p) => p.closed_on], ["Archived", 10, "text", (p) => (p.archived_at ? "Yes" : null)],
      ["Deal date", 12, "date", (p) => p.deal_date], ["Renovation finished", 12, "date", (p) => p.ready_date], ["Advertised from", 12, "date", (p) => p.listed_date], ["Sold on", 12, "date", (p) => p.sold_date], ["Days to sell", 10, "count", (p) => daysToSell(p)], ["Days from signing", 10, "count", (p) => daysToSell(p, "signed")], ["SPA", 12, "date", (p) => p.spa_date], ["Loan approved", 12, "date", (p) => p.loan_date], ["Money received", 12, "date", (p) => p.paid_date], ["Agreement signed", 12, "date", (p) => p.agreement_signed], ["PA signed", 12, "date", (p) => p.poa_signed], ["Agreement ends", 12, "date", (p) => p.agreement_end], ["PA ends", 12, "date", (p) => p.poa_end], ["Notes", 40, "text", (p) => p.notes],
    ], list),
    table<Expense>("Expenses", [
      ["Project no.", 9, "count", no], ["Project", 34, "text", name], ["Date", 12, "date", (e) => e.spent_on], ["Category", 24, "text", (e) => en(e.category)], ["Amount (RM)", 16, "rm", (e) => (e.voided_at ? null : e.refund ? -e.amount : e.amount)], ["Status", 11, "text", (e) => (e.voided_at ? "Cancelled" : e.refund ? "Refund" : "Valid")], ["Original amount if cancelled (RM)", 16, "rm", (e) => (e.voided_at ? e.amount : null)], ["Reason for cancelling", 28, "text", (e) => e.void_reason], ["Paid to", 28, "text", (e) => e.paid_to], ["Taken off net price", 12, "text", (e) => (e.advance ? "Yes" : null)], ["Has receipt", 9, "text", (e) => (e.receipt_path ? "Yes" : "No")], ["Notes", 40, "text", (e) => e.notes],
    ], [...expenses].sort((a, b) => (no(a) ?? 0) - (no(b) ?? 0) || a.spent_on.localeCompare(b.spent_on))),
    table<Voucher>("Vouchers", [
      ["Voucher no.", 12, "text", (v) => pv(v.no)], ["Payment date", 13, "date", (v) => v.paid_on], ["Project no.", 9, "count", no], ["Project", 34, "text", name], ["Paid to", 28, "text", (v) => v.payee], ["Amount (RM)", 16, "rm", (v) => (v.voided_at ? null : v.amount)], ["Status", 10, "text", (v) => (v.voided_at ? "Cancelled" : "Valid")], ["Original amount of cancelled voucher (RM)", 16, "rm", (v) => (v.voided_at ? v.amount : null)], ["Reason for cancelling", 28, "text", (v) => v.void_reason],
      ["For", 40, "text", (v) => en(v.description)], ["Payment method", 15, "text", (v) => en(v.method)], ["Reference no.", 20, "text", (v) => v.reference], ["SSM / IC no.", 20, "text", (v) => v.payee_id], ["Payee bank", 16, "text", (v) => v.payee_bank], ["Payee account no.", 20, "text", (v) => v.payee_account], ["Has slip", 9, "text", (v) => (v.slip_path ? "Yes" : "No")], ["Recorded on", 13, "date", (v) => new Date(Date.parse(v.created_at) + 288e5).toISOString()],
    ], [...vouchers].sort((a, b) => a.no - b.no)),
    table<Owner>("Owners", [["Name", 30, "text", (o) => o.name], ["Phone", 18, "text", (o) => o.phone], ["Email", 28, "text", (o) => o.email], ["Project", 40, "text", (o) => list.filter((p) => p.owner_id === o.id).map((p) => `Project ${p.no}, ${p.name}`).join("; ")], ["Notes", 40, "text", (o) => o.notes]], owners),
    table<(typeof files)[number]>("Videos and documents", [["Project no.", 9, "count", no], ["Project", 34, "text", name], ["Type", 20, "text", (f) => f.kind], ["File name or link", 60, "text", (f) => f.name]], files),
    table<Staff>("Staff", [["Name", 30, "text", (x) => x.name], ["IC no.", 18, "text", (x) => x.ic], ["Position", 22, "text", (x) => x.position], ["Phone", 16, "text", (x) => x.phone], ["Started work", 12, "date", (x) => x.joined_on], ["Basic salary (RM)", 14, "rm", (x) => x.basic], ["EPF (KWSP) no.", 16, "text", (x) => x.epf_no], ["SOCSO (PERKESO) no.", 16, "text", (x) => x.socso_no], ["Income tax no.", 16, "text", (x) => x.tax_no], ["Bank", 16, "text", (x) => x.bank], ["Account no.", 20, "text", (x) => x.account], ["Status", 12, "text", (x) => (x.active ? "Active" : "Left")]], [...staff].sort((a, b) => a.name.localeCompare(b.name))),
    table<Payslip>("Payslips", [
      ["Payslip no.", 12, "text", (x) => ps(x.no)], ["Pay month", 16, "text", (x) => monthName(x.month)], ["Payment date", 13, "date", (x) => x.paid_on], ["Name", 30, "text", (x) => x.name], ["Status", 10, "text", (x) => (x.voided_at ? "Cancelled" : "Valid")], ["Basic salary (RM)", 14, "rm", (x) => (x.voided_at ? null : x.basic)], ["Gross pay (RM)", 14, "rm", (x) => (x.voided_at ? null : x.gross)], ["Deductions (RM)", 14, "rm", (x) => (x.voided_at ? null : x.deducted)], ["Net pay (RM)", 14, "rm", (x) => (x.voided_at ? null : x.net)],
      ["Other earnings", 36, "text", (x) => lines(x.earnings)], ["Deduction details", 44, "text", (x) => lines(x.deductions)], ["Employer contributions", 44, "text", (x) => lines(x.employer)], ["Payment method", 15, "text", (x) => en(x.method)], ["Reference no.", 20, "text", (x) => x.reference], ["Reason for cancelling", 28, "text", (x) => x.void_reason],
    ], [...payslips].sort((a, b) => a.no - b.no)),
    table<Entry>("Finance", [
      ["Date", 12, "date", (e) => e.on_date], ["Financial year", 11, "count", (e) => yearOf(e.on_date, s.fy_start)], ["Group", 18, "text", (e) => ledger(e.ledger).group], ["Ledger", 34, "text", (e) => e.ledger], ["Money in (RM)", 16, "rm", (e) => (!e.voided_at && ledger(e.ledger).flow === "in" ? e.amount : null)], ["Money out (RM)", 16, "rm", (e) => (!e.voided_at && ledger(e.ledger).flow === "out" ? e.amount : null)], ["Status", 11, "text", (e) => (e.voided_at ? "Cancelled" : "Valid")], ["Original amount if cancelled (RM)", 16, "rm", (e) => (e.voided_at ? e.amount : null)], ["Reason for cancelling", 28, "text", (e) => e.void_reason], ["For tax", 24, "text", (e) => e.tax && TAX[e.tax].name],
      ["Received from or paid to", 28, "text", (e) => e.party], ["Bank or cash", 14, "text", (e) => (e.account === "Director" ? "Paid by the director" : e.account)], ["Reference no.", 20, "text", (e) => e.reference], ["Has receipt", 9, "text", (e) => (e.receipt_path ? "Yes" : "No")], ["Details", 40, "text", (e) => e.notes],
    ], [...entries].sort((a, b) => a.on_date.localeCompare(b.on_date))),
    table<SaleMoney>("Sale money", [
      ["Project no.", 9, "count", no], ["Project", 34, "text", name], ["Date", 12, "date", (m) => m.on_date], ["Type", 24, "text", (m) => ({ in: "Received from the buyer", refund: "Returned to the buyer", owner: "Paid to the owner" })[m.kind]], ["Amount (RM)", 16, "rm", (m) => (m.voided_at ? null : m.amount)], ["Status", 11, "text", (m) => (m.voided_at ? "Cancelled" : "Valid")], ["Original amount if cancelled (RM)", 16, "rm", (m) => (m.voided_at ? m.amount : null)], ["Reason for cancelling", 28, "text", (m) => m.void_reason], ["Reference no.", 20, "text", (m) => m.reference], ["Has slip", 9, "text", (m) => (m.receipt_path ? "Yes" : "No")], ["Notes", 40, "text", (m) => m.notes],
    ], [...sale].sort((a, b) => (no(a) ?? 0) - (no(b) ?? 0) || a.on_date.localeCompare(b.on_date))),
    table<Task>("Tasks", [["Project no.", 9, "count", no], ["Project", 34, "text", name], ["Task", 44, "text", (t) => t.title], ["Given to", 24, "text", (t) => (t.staff_id ? staff.find((x) => x.id === t.staff_id)?.name : "Owner of the company")], ["Due", 12, "date", (t) => t.due_on], ["Status", 10, "text", (t) => (t.done_at ? "Done" : "Open")], ["Done on", 12, "date", (t) => t.done_at && when(t.done_at).on], ["Notes", 40, "text", (t) => t.notes]], [...tasks].sort((a, b) => (no(a) ?? 0) - (no(b) ?? 0) || (a.due_on ?? "9").localeCompare(b.due_on ?? "9"))),
    table<Activity>("Activity", [["Date", 12, "date", (a) => when(a.at).on], ["Time", 8, "text", (a) => when(a.at).time], ["Project no.", 9, "count", no], ["Project", 34, "text", name], ["What happened", 28, "text", (a) => history([a])[0].title], ["Details", 70, "text", (a) => history([a])[0].notes.join("; ")]], activity),
    table<ReturnType<typeof calendar>[number]>("Company dates", [["Due", 12, "date", (i) => i.due], ["What", 50, "text", (i) => i.name], ["To", 24, "text", (i) => i.to], ["Status", 12, "text", (i) => STATE[i.state]], ["Done on", 12, "date", (i) => i.filing?.done_on], ["Reference no.", 20, "text", (i) => i.filing?.reference], ["Has proof", 10, "text", (i) => (i.state === "done" ? (i.filing?.receipt_path ? "Yes" : "No") : null)], ["Notes", 40, "text", (i) => i.filing?.notes]], company ? calendar(company, on) : []),
    table<CompanyFile>("Company papers", [["Type", 24, "text", (f) => f.kind], ["Name", 40, "text", (f) => f.name], ["Number", 20, "text", (f) => f.number], ["Runs out on", 12, "date", (f) => f.expires_on], ["Older version", 12, "text", (f) => (f.replaced ? "Yes" : null)], ["Notes", 40, "text", (f) => f.notes]], papers),
    table<Check>("Cash balances", [["Date", 12, "date", (c) => c.on_date], ["Bank and cash (RM)", 18, "rm", (c) => c.amount], ["Notes", 40, "text", (c) => c.notes]], checks),
    table<Plan>("Planned payments", [["Next date", 12, "date", (p) => nextOn(p)], ["What", 40, "text", (p) => p.title], ["Money in (RM)", 14, "rm", (p) => (p.flow === "in" ? p.amount : null)], ["Money out (RM)", 14, "rm", (p) => (p.flow === "out" ? p.amount : null)], ["Every month", 12, "text", (p) => (p.monthly ? "Yes" : null)], ["Until", 12, "date", (p) => p.until], ["How sure", 12, "text", (p) => p.certainty], ["Status", 12, "text", (p) => (p.cancelled_at ? "Cancelled" : isOpen(p) ? "To come" : "Done")], ["Notes", 40, "text", (p) => p.notes]], plans),
  ];
}
