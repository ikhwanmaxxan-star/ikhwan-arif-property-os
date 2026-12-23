import type { Doc, Expense, Media, Project, Voucher } from "./types";
import { pv } from "./voucher.ts";

export type BackupFile = { name: string; url: string; video?: boolean } | { name: string; text: string; video?: boolean };
/** A name that Windows, Mac and phones all accept. */
export const clean = (s: string) => s.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 90).replace(/[. ]+$/, "") || "fail";
const ext = (path: string) => path.split(".").pop()!;

/** Every file of one project, sorted into folders. A file whose link is missing is still listed, so it is reported and not left out quietly. */
export function backupFiles(d: { project: Project; expenses: Expense[]; media: Media[]; docs: Doc[]; vouchers: Voucher[] }) {
  const root = clean(`Projek ${d.project.no} - ${d.project.name}`), out: BackupFile[] = [], n = (i: number) => String(i + 1).padStart(2, "0");
  const add = (name: string, url: string | undefined, video = false) => out.push({ name: `${root}/${name}`, url: url ?? "", video });
  for (const [kind, folder] of [["before", "Gambar sebelum"], ["after", "Gambar selepas"]] as const) d.media.filter((m) => m.kind === kind && m.path).forEach((m, i) => add(`${folder}/${n(i)}.${ext(m.path!)}`, m.src));
  d.media.filter((m) => m.kind === "video" && m.path).forEach((m, i) => add(`Video/${n(i)}.${ext(m.path!)}`, m.src, true));
  const urls = d.media.flatMap((m) => (m.url ? [m.url] : []));
  if (urls.length) out.push({ name: `${root}/Video/link video.txt`, text: urls.join("\r\n") });
  d.expenses.filter((e) => e.receipt_path).forEach((e, i) => add(`Resit/${n(i)} ${clean(`${e.spent_on} ${e.category} RM${e.amount.toFixed(2)} ${e.paid_to ?? ""}`)}.${ext(e.receipt_path!)}`, e.receipt));
  d.docs.forEach((x, i) => add(`Dokumen/${n(i)} ${clean(`${x.kind} - ${x.name.replace(/\.[^.]+$/, "")}`)}.${ext(x.path)}`, x.src));
  d.vouchers.filter((v) => v.slip_path).forEach((v) => add(`Voucher/Slip ${pv(v.no)}.${ext(v.slip_path!)}`, v.slip));
  if (d.vouchers.length) add("Voucher/Semua voucher.pdf", `/voucher?projek=${d.project.id}`);
  return out;
}
