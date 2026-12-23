import type { Library } from "./db";
import { parseCsv, toCsv, type Cell, type Table } from "./import";
import { saveBlob } from "./png";
import type { Fund, Prices } from "./types";

const MAX = 20 * 1024 * 1024;
export type FileError = "size" | "old-excel" | "type" | "open" | "empty";
/** Reads a table on this device. Nothing is uploaded. */
export async function readTable(file: File): Promise<Table | FileError> {
  if (file.size > MAX) return "size";
  const ext = file.name.toLowerCase().split(".").pop();
  let t: Table;
  if (ext === "xls") return "old-excel";
  if (ext === "xlsx") {
    const { default: read } = await import("read-excel-file/browser");
    try { t = (await read(file)).map((s) => s.data as Cell[][]).sort((a, b) => b.length - a.length)[0] ?? []; } catch { return "open"; }
  } else if (ext === "csv" || ext === "tsv" || ext === "txt") t = parseCsv(await file.text());
  else return "type";
  return t.length ? t : "empty";
}
export const saveCsv = (rows: unknown[][], name: string) => saveBlob(new Blob([toCsv(rows)], { type: "text/csv;charset=utf-8" }), name);
export const saveJson = (v: unknown, name: string) => saveBlob(new Blob([JSON.stringify(v)], { type: "application/json" }), name);
export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "fund";

const cell = (v: string | number | boolean | null) => (v === null || v === "" ? null : typeof v === "number" ? { value: v, type: Number } : { value: String(v), type: String });
export async function saveExcel(funds: Fund[], prices: Prices[], sources: Library["sources"], name: string) {
  const { default: write } = await import("write-excel-file/universal-single-thread");
  const nameOf = new Map(funds.map((f) => [f.id, f.name])), head = (h: string[]) => h.map((value) => ({ value, type: String, fontWeight: "bold" as const }));
  const sheet = (sheet: string, h: string[], rows: (string | number | boolean | null)[][]) => ({ sheet, data: [head(h), ...rows.map((r) => r.map(cell))], columns: h.map((_, i) => ({ width: i ? 16 : 34 })), stickyRowsCount: 1 });
  const blob = await write([
    sheet("Funds", ["name", "code", "provider", "shariah", "risk", "launch_date", "currency", "management_fee", "sales_charge", "source_url", "verified_at"], funds.map((f) => [f.name, f.code, f.provider, f.shariah, f.risk, f.launchDate, f.currency, f.mgmtFee, f.salesCharge, f.sourceUrl, f.verifiedAt])),
    sheet("NAV", ["fund", "date", "nav"], prices.flatMap((p) => p.nav.map((x) => [nameOf.get(p.fundId) ?? p.fundId, x.d, x.nav]))),
    sheet("Distributions", ["fund", "date", "distribution per unit"], prices.flatMap((p) => p.dists.map((x) => [nameOf.get(p.fundId) ?? p.fundId, x.d, x.perUnit]))),
    sheet("Splits", ["fund", "date", "ratio"], prices.flatMap((p) => p.splits.map((x) => [nameOf.get(p.fundId) ?? p.fundId, x.d, x.ratio]))),
    sheet("Sources", ["fund", "kind", "name", "url", "document_date", "imported_at", "rows", "file"], sources.map((s) => [nameOf.get(s.fundId) ?? s.fundId, s.kind, s.name, s.url, s.documentDate, s.importedAt, s.rows, s.file])),
  ] as Parameters<typeof write>[0]).toBlob();
  await saveBlob(blob, name);
}

/** Accepts only a backup made by this app, and drops anything that is not the expected shape. */
export function readBackup(text: string): Library | null {
  try {
    const j = JSON.parse(text) as { app?: string; library?: Library };
    const l = j.library, date = /^\d{4}-\d{2}-\d{2}$/;
    if (j.app !== "wealth-lens" || !l || !Array.isArray(l.funds) || !Array.isArray(l.prices) || !Array.isArray(l.sources)) return null;
    const safe = (u: unknown) => (typeof u === "string" && /^https:\/\//i.test(u) ? u : null), arr = <T,>(x: T[] | undefined) => (Array.isArray(x) ? x : []);
    const funds = l.funds.filter((f) => f && typeof f.id === "string" && typeof f.name === "string" && !f.demo).map((f) => ({ ...f, demo: false, kind: f.kind === "benchmark" ? "benchmark" as const : "fund" as const, holdings: arr(f.holdings), sectors: arr(f.sectors), countries: arr(f.countries), factSheetUrl: safe(f.factSheetUrl), phsUrl: safe(f.phsUrl), sourceUrl: safe(f.sourceUrl) }));
    const ids = new Set(funds.map((f) => f.id));
    return { funds, prices: l.prices.filter((p) => ids.has(p?.fundId)).map((p) => ({ fundId: p.fundId, nav: arr(p.nav).filter((x) => date.test(x.d) && x.nav > 0), dists: arr(p.dists).filter((x) => date.test(x.d) && x.perUnit > 0), splits: arr(p.splits).filter((x) => date.test(x.d) && x.ratio > 0) })), sources: l.sources.filter((s) => ids.has(s?.fundId) && typeof s.id === "string").map((s) => ({ ...s, url: safe(s.url) })) };
  } catch { return null; }
}
