import type { SheetData } from "write-excel-file/universal-single-thread";
import { budget, daysToSell, money, totals } from "./calc.ts";
import type { Doc, Expense, Media, Owner, Payslip, Project, Settings, Staff, Voucher } from "./types";
import { monthName, ps, type Line } from "./payslip.ts";
import { pv } from "./voucher.ts";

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

export type Records = { settings: Settings; projects: Project[]; expenses: Expense[]; owners: Owner[]; media: Media[]; docs: Doc[]; vouchers: Voucher[]; staff: Staff[]; payslips: Payslip[]; on: string };
const lines = (list: Line[]) => list.map((l) => `${l.label}: ${l.amount.toFixed(2)}`).join("; ");

/** Every record in the app, one sheet for each kind. Photos and files themselves are not in it. */
export function workbook({ settings: s, projects, expenses, owners, media, docs, vouchers, staff, payslips, on }: Records) {
  const t = totals(projects), list = [...projects].sort((a, b) => a.no - b.no), of = new Map(projects.map((p) => [p.id, p]));
  const no = (x: { project_id: string }) => of.get(x.project_id)?.no, name = (x: { project_id: string }) => of.get(x.project_id)?.name;
  const facts: [string, string | number | null, Kind][] = [
    ["Syarikat", s.company, "text"], ["No. SSM", s.ssm, "text"], ["Alamat", s.address, "text"], ["Telefon", s.phone, "text"], ["Akaun medsos", s.handle, "text"], ["Bank", s.bank_name, "text"], ["No. akaun bank", s.bank_account, "text"], ["Tarikh fail ini", on, "date"],
    ["Projek terjual", t.sold, "count"], ["Projek belum terjual", t.open, "count"], ["Untung dah terima (RM)", t.received, "rm"], ["Untung belum terima (RM)", t.pending, "rm"], ["Modal sedang jalan (RM)", t.active, "rm"], ["Purata ROI", t.roi, "pct"], ["Purata masa terjual (hari)", t.days, "count"],
  ];
  const files = [...media.filter((m) => m.kind === "video").map((m) => ({ project_id: m.project_id, kind: "Video", name: m.url ?? m.caption })), ...docs.map((d) => ({ project_id: d.project_id, kind: d.kind, name: d.name }))].sort((a, b) => (no(a) ?? 0) - (no(b) ?? 0));
  return [
    { sheet: "Ringkasan", columns: [{ width: 28 }, { width: 48 }], data: facts.map(([k, v, kind]) => { const c = cell(v, kind); return [{ value: k, type: String, fontWeight: "bold", alignVertical: "top" }, c && { ...c, align: "left" }]; }) as SheetData },
    table<Project>("Projek", [
      ["No.", 6, "count", (p) => p.no], ["Projek", 34, "text", (p) => p.name], ["Kawasan", 16, "text", (p) => p.area], ["Alamat", 34, "text", (p) => p.address], ["Jenis rumah", 18, "text", (p) => p.property_type], ["Status", 13, "text", (p) => p.status], ["Owner", 24, "text", (p) => p.owner_name],
      ["Harga bersih owner (RM)", 16, "rm", (p) => p.deal_price], ["Jumlah belanja / modal (RM)", 16, "rm", (p) => money(p).capital], ["Dibayar awal kepada owner, ditolak harga bersih (RM)", 20, "rm", (p) => p.advance], ["Harga jual paling rendah tanpa rugi (RM)", 18, "rm", (p) => money(p).floor],
      ["Harga sasaran (RM)", 16, "rm", (p) => p.target_price], ["Harga jual (RM)", 16, "rm", (p) => p.sale_price], ["Untung sebenar (RM)", 16, "rm", (p) => (p.status === "Terjual" ? money(p).profit : null)], ["ROI sebenar", 10, "pct", (p) => (p.status === "Terjual" ? money(p).roi : null)], ["Anggaran untung (RM)", 16, "rm", (p) => (p.status === "Terjual" ? null : money(p).profit)],
      ["Bajet reno (RM)", 16, "rm", (p) => p.reno_budget], ["Belanja reno (RM)", 16, "rm", (p) => p.reno_spent], ["Baki bajet reno (RM)", 16, "rm", (p) => budget(p)?.left],
      ["Tarikh deal", 12, "date", (p) => p.deal_date], ["Siap renovation", 12, "date", (p) => p.ready_date], ["Mula iklan", 12, "date", (p) => p.listed_date], ["Tarikh terjual", 12, "date", (p) => p.sold_date], ["Hari untuk terjual", 10, "count", (p) => daysToSell(p)], ["Hari dari sign", 10, "count", (p) => daysToSell(p, "signed")], ["SPA", 12, "date", (p) => p.spa_date], ["Loan lulus", 12, "date", (p) => p.loan_date], ["Duit masuk", 12, "date", (p) => p.paid_date], ["Sign agreement", 12, "date", (p) => p.agreement_signed], ["Sign PA", 12, "date", (p) => p.poa_signed], ["Agreement tamat", 12, "date", (p) => p.agreement_end], ["PA tamat", 12, "date", (p) => p.poa_end], ["Nota", 40, "text", (p) => p.notes],
    ], list),
    table<Expense>("Belanja", [
      ["No. projek", 9, "count", no], ["Projek", 34, "text", name], ["Tarikh", 12, "date", (e) => e.spent_on], ["Kategori", 24, "text", (e) => e.category], ["Jumlah (RM)", 16, "rm", (e) => e.amount], ["Dibayar kepada", 28, "text", (e) => e.paid_to], ["Ditolak harga bersih", 12, "text", (e) => (e.advance ? "Ya" : null)], ["Ada resit", 9, "text", (e) => (e.receipt_path ? "Ya" : "Tiada")], ["Nota", 40, "text", (e) => e.notes],
    ], [...expenses].sort((a, b) => (no(a) ?? 0) - (no(b) ?? 0) || a.spent_on.localeCompare(b.spent_on))),
    table<Voucher>("Voucher", [
      ["No. voucher", 12, "text", (v) => pv(v.no)], ["Tarikh bayaran", 13, "date", (v) => v.paid_on], ["No. projek", 9, "count", no], ["Projek", 34, "text", name], ["Dibayar kepada", 28, "text", (v) => v.payee], ["Jumlah (RM)", 16, "rm", (v) => (v.voided_at ? null : v.amount)], ["Status", 10, "text", (v) => (v.voided_at ? "Batal" : "Sah")], ["Jumlah asal voucher batal (RM)", 16, "rm", (v) => (v.voided_at ? v.amount : null)], ["Sebab batal", 28, "text", (v) => v.void_reason],
      ["Untuk", 40, "text", (v) => v.description], ["Cara bayaran", 15, "text", (v) => v.method], ["No. rujukan", 20, "text", (v) => v.reference], ["No. SSM / IC", 20, "text", (v) => v.payee_id], ["Bank penerima", 16, "text", (v) => v.payee_bank], ["No. akaun penerima", 20, "text", (v) => v.payee_account], ["Ada slip", 9, "text", (v) => (v.slip_path ? "Ya" : "Tiada")], ["Direkod pada", 13, "date", (v) => new Date(Date.parse(v.created_at) + 288e5).toISOString()],
    ], [...vouchers].sort((a, b) => a.no - b.no)),
    table<Owner>("Owner", [["Nama", 30, "text", (o) => o.name], ["Telefon", 18, "text", (o) => o.phone], ["Email", 28, "text", (o) => o.email], ["Projek", 40, "text", (o) => list.filter((p) => p.owner_id === o.id).map((p) => `Projek ${p.no}, ${p.name}`).join("; ")], ["Nota", 40, "text", (o) => o.notes]], owners),
    table<(typeof files)[number]>("Video dan dokumen", [["No. projek", 9, "count", no], ["Projek", 34, "text", name], ["Jenis", 20, "text", (f) => f.kind], ["Nama fail atau link", 60, "text", (f) => f.name]], files),
    table<Staff>("Staf", [["Nama", 30, "text", (x) => x.name], ["No. IC", 18, "text", (x) => x.ic], ["Jawatan", 22, "text", (x) => x.position], ["Telefon", 16, "text", (x) => x.phone], ["Mula kerja", 12, "date", (x) => x.joined_on], ["Gaji pokok (RM)", 14, "rm", (x) => x.basic], ["No. KWSP", 16, "text", (x) => x.epf_no], ["No. PERKESO", 16, "text", (x) => x.socso_no], ["No. cukai", 16, "text", (x) => x.tax_no], ["Bank", 16, "text", (x) => x.bank], ["No. akaun", 20, "text", (x) => x.account], ["Status", 12, "text", (x) => (x.active ? "Aktif" : "Berhenti")]], [...staff].sort((a, b) => a.name.localeCompare(b.name))),
    table<Payslip>("Payslip", [
      ["No. payslip", 12, "text", (x) => ps(x.no)], ["Bulan gaji", 16, "text", (x) => monthName(x.month)], ["Tarikh bayaran", 13, "date", (x) => x.paid_on], ["Nama", 30, "text", (x) => x.name], ["Status", 10, "text", (x) => (x.voided_at ? "Batal" : "Sah")], ["Gaji pokok (RM)", 14, "rm", (x) => (x.voided_at ? null : x.basic)], ["Gaji kasar (RM)", 14, "rm", (x) => (x.voided_at ? null : x.gross)], ["Potongan (RM)", 14, "rm", (x) => (x.voided_at ? null : x.deducted)], ["Gaji bersih (RM)", 14, "rm", (x) => (x.voided_at ? null : x.net)],
      ["Pendapatan lain", 36, "text", (x) => lines(x.earnings)], ["Butiran potongan", 44, "text", (x) => lines(x.deductions)], ["Caruman majikan", 44, "text", (x) => lines(x.employer)], ["Cara bayaran", 15, "text", (x) => x.method], ["No. rujukan", 20, "text", (x) => x.reference], ["Sebab batal", 28, "text", (x) => x.void_reason],
    ], [...payslips].sort((a, b) => a.no - b.no)),
  ];
}
