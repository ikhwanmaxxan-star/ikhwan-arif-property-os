import type { Doc, Expense, Media, Project, SaleMoney, Voucher } from "./types";
import type { Entry } from "./finance";
import { en } from "./words.ts";
import { pv } from "./voucher.ts";

export type BackupFile = { name: string; url: string; video?: boolean } | { name: string; text: string; video?: boolean };
/** A name that Windows, Mac and phones all accept. */
export const clean = (s: string) => s.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 90).replace(/[. ]+$/, "") || "file";
const ext = (path: string) => path.split(".").pop()!;

/** Every file of one project, sorted into folders. A file whose link is missing is still listed, so it is reported and not left out quietly. */
export function backupFiles(d: { project: Project; expenses: Expense[]; media: Media[]; docs: Doc[]; vouchers: Voucher[]; sale?: SaleMoney[] }) {
  const root = clean(`Project ${d.project.no} - ${d.project.name}`), out: BackupFile[] = [], n = (i: number) => String(i + 1).padStart(2, "0");
  const add = (name: string, url: string | undefined, video = false) => out.push({ name: `${root}/${name}`, url: url ?? "", video });
  for (const [kind, folder] of [["before", "Before photos"], ["after", "After photos"]] as const) d.media.filter((m) => m.kind === kind && m.path).forEach((m, i) => add(`${folder}/${n(i)}.${ext(m.path!)}`, m.src));
  d.media.filter((m) => m.kind === "video" && m.path).forEach((m, i) => add(`Video/${n(i)}.${ext(m.path!)}`, m.src, true));
  const urls = d.media.flatMap((m) => (m.url ? [m.url] : []));
  if (urls.length) out.push({ name: `${root}/Video/video links.txt`, text: urls.join("\r\n") });
  d.expenses.filter((e) => e.receipt_path).forEach((e, i) => add(`Receipts/${n(i)} ${clean(`${e.spent_on} ${en(e.category)} RM${e.amount.toFixed(2)} ${e.paid_to ?? ""}`)}.${ext(e.receipt_path!)}`, e.receipt));
  (d.sale ?? []).filter((m) => m.receipt_path).forEach((m, i) => add(`Sale money/${n(i)} ${clean(`${m.on_date} ${m.kind === "in" ? "received" : m.kind === "owner" ? "to owner" : "refund"} RM${m.amount.toFixed(2)}`)}.${ext(m.receipt_path!)}`, m.receipt));
  d.docs.forEach((x, i) => add(`Documents/${n(i)} ${clean(`${en(x.kind)} - ${x.name.replace(/\.[^.]+$/, "")}`)}.${ext(x.path)}`, x.src));
  d.vouchers.filter((v) => v.slip_path).forEach((v) => add(`Vouchers/Slip ${pv(v.no)}.${ext(v.slip_path!)}`, v.slip));
  if (d.vouchers.length) add("Vouchers/All vouchers.pdf", `/voucher?projek=${d.project.id}`);
  return out;
}

/** The receipts of one financial year, named so they can be matched to the Excel file. */
export const financeFiles = (list: Entry[], year: number): BackupFile[] => list.filter((e) => e.receipt_path).sort((a, b) => a.on_date.localeCompare(b.on_date)).map((e, i) => ({ name: `Finance ${year}/${String(i + 1).padStart(3, "0")} ${clean(`${e.on_date} ${e.ledger} RM${e.amount.toFixed(2)} ${e.party ?? ""}`)}.${ext(e.receipt_path!)}`, url: e.receipt ?? "" }));
