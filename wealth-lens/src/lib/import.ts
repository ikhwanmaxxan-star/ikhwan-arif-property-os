/** Reads and checks imported tables. Nothing here writes to storage. */
import { dayNum, fromDay } from "./finance.ts";
import type { AssetClass, Fund, Prices, Region } from "./types.ts";

export type Kind = "nav" | "dist" | "split" | "fund";
export type Cell = string | number | boolean | Date | null | undefined;
export type Table = Cell[][];

/** CSV with quotes, commas, semicolons or tabs, and an optional byte-order mark. */
export function parseCsv(text: string): string[][] {
  text = text.replace(/^\uFEFF/, "");
  const head = text.split(/\r?\n/, 1)[0];
  const sep = ["\t", ";", ","].find((c) => head.includes(c)) ?? ",";
  const rows: string[][] = [];
  let row: string[] = [], cur = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c === '"') { if (text[i + 1] === '"') { cur += c; i++; } else quoted = false; } else cur += c; }
    else if (c === '"' && cur === "") quoted = true;
    else if (c === sep) { row.push(cur); cur = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cur); rows.push(row); row = []; cur = ""; }
    else cur += c;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim()));
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MALAY: Record<string, string> = { mac: "mar", mei: "may", jul: "jul", julai: "jul", ogo: "aug", ogos: "aug", okt: "oct", dis: "dec", jun: "jun" };
/** 2024-03-05, 5/3/2024 (day first, as used in Malaysia), 5 Mar 2024, or an Excel date. Null when it is not a real date. */
export function parseDate(v: Cell): string | null {
  if (v instanceof Date) return Number.isNaN(+v) ? null : v.toISOString().slice(0, 10);
  if (typeof v === "number") return v > 20000 && v < 80000 ? fromDay(Math.floor(v) - 25569) : null;
  const s = String(v ?? "").trim();
  let y = 0, m = 0, d = 0, x: RegExpMatchArray | null;
  if ((x = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T ].*)?$/))) [y, m, d] = [+x[1], +x[2], +x[3]];
  else if ((x = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/))) [d, m, y] = [+x[1], +x[2], +x[3]];
  else if ((x = s.match(/^(\d{1,2})[- ]([A-Za-z]{3,9})[- ,]+(\d{4})$/))) { const k = x[2].toLowerCase(); d = +x[1]; y = +x[3]; m = MONTHS.indexOf(MALAY[k] ?? MALAY[k.slice(0, 3)] ?? k.slice(0, 3)) + 1; }
  if (!y || m < 1 || m > 12 || d < 1) return null;
  const iso = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const t = new Date(iso + "T00:00:00Z");
  return Number.isNaN(+t) || t.toISOString().slice(0, 10) !== iso ? null : iso;
}
export function parseNumber(v: Cell): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  const s = String(v ?? "").trim().replace(/^(RM|MYR|USD)\s*/i, "").replace(/%$/, "").replace(/,(?=\d{3}(\D|$))/g, "").trim();
  return /^[-+]?(\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : null;
}

const ALIAS: Record<string, string[]> = {
  date: ["date", "tarikh", "nav date", "price date", "ex date", "ex-date", "split date"],
  nav: ["nav", "nav per unit", "nav/unit", "price", "harga", "nab", "nab seunit", "unit price", "close"],
  perUnit: ["distribution", "distribution per unit", "gross distribution", "net distribution", "agihan", "agihan seunit", "per unit", "amount"],
  ratio: ["ratio", "split ratio", "nisbah", "split"],
};
const norm = (v: Cell) => String(v ?? "").trim().toLowerCase().replace(/[_\s]+/g, " ").replace(/\s*\((rm|myr|%|sen)\)$/, "");
export type Issue = { level: "error" | "warning"; row: number | null; code: "columns" | "date" | "number" | "future" | "dup-file" | "conflict" | "jump" | "gap" | "sen"; detail: string };
export type Parsed = { rows: { d: string; v: number; row: number; state: "new" | "same" | "changed" }[]; issues: Issue[]; total: number };

/** "2:1", "2 for 1" and "2" mean one unit became two; "1:2" (bonus style) is refused as unclear rather than guessed. */
function parseRatio(v: Cell): number | null {
  const n = parseNumber(v);
  if (n !== null) return n;
  const m = String(v ?? "").match(/^\s*(\d+(?:\.\d+)?)\s*(?::|for|to)\s*1\s*$/i);
  return m ? Number(m[1]) : null;
}

export function checkSeries(table: Table, kind: "nav" | "dist" | "split", old: Prices | undefined, today: string): Parsed {
  const issues: Issue[] = [], rows: Parsed["rows"] = [];
  const field = kind === "nav" ? "nav" : kind === "dist" ? "perUnit" : "ratio";
  const h = table.findIndex((r) => r.some((c) => ALIAS.date.includes(norm(c))) && r.some((c) => ALIAS[field].includes(norm(c))));
  if (h < 0) return { rows, total: 0, issues: [{ level: "error", row: null, code: "columns", detail: `${ALIAS.date[0]}, ${ALIAS[field][0]}` }] };
  const di = table[h].findIndex((c) => ALIAS.date.includes(norm(c))), vi = table[h].findIndex((c) => ALIAS[field].includes(norm(c)));
  const have = new Map<string, number>(kind === "nav" ? old?.nav.map((x) => [x.d, x.nav]) : kind === "dist" ? old?.dists.map((x) => [x.d, x.perUnit]) : old?.splits.map((x) => [x.d, x.ratio]));
  const seen = new Map<string, number>();
  let total = 0;
  table.slice(h + 1).forEach((r, i) => {
    const row = h + i + 2;
    if (!r.some((c) => String(c ?? "").trim())) return;
    total++;
    const d = parseDate(r[di]), v = kind === "split" ? parseRatio(r[vi]) : parseNumber(r[vi]);
    if (!d) return issues.push({ level: "error", row, code: "date", detail: String(r[di] ?? "") });
    if (v === null || v <= 0) return issues.push({ level: "error", row, code: "number", detail: String(r[vi] ?? "") });
    if (d > today) return issues.push({ level: "error", row, code: "future", detail: d });
    if (seen.has(d)) { issues.push({ level: seen.get(d) === v ? "warning" : "error", row, code: "dup-file", detail: d }); return; }
    seen.set(d, v);
    const before = have.get(d);
    if (before !== undefined && before !== v) issues.push({ level: "warning", row, code: "conflict", detail: `${d}: ${before} → ${v}` });
    rows.push({ d, v, row, state: before === undefined ? "new" : before === v ? "same" : "changed" });
  });
  rows.sort((a, b) => (a.d < b.d ? -1 : 1));
  if (kind === "nav") {
    const merged = new Map(old?.nav.map((x) => [x.d, x.nav]));
    for (const r of rows) merged.set(r.d, r.v);
    const imported = new Set(rows.map((r) => r.d));
    for (const x of quality({ fundId: "", nav: [...merged].map(([d, nav]) => ({ d, nav })), dists: old?.dists ?? [], splits: old?.splits ?? [] })) if (imported.has(x.d) || imported.has(x.from)) issues.push({ level: "warning", row: rows.find((r) => r.d === x.d)?.row ?? null, code: x.code, detail: x.detail });
  }
  if (kind === "dist" && rows.some((r) => { const n = old?.nav.filter((x) => x.d <= r.d).at(-1)?.nav; return n !== undefined && r.v > n * 0.5; })) issues.push({ level: "error", row: null, code: "sen", detail: "" });
  return { rows, issues, total };
}

/** Holes longer than 10 days and one-day moves over 20% that no distribution or split explains. */
export function quality(p: Prices): { code: "gap" | "jump"; d: string; from: string; detail: string }[] {
  const nav = [...p.nav].sort((a, b) => (a.d < b.d ? -1 : 1)), out: ReturnType<typeof quality> = [];
  for (let i = 1; i < nav.length; i++) {
    const a = nav[i - 1], b = nav[i], days = dayNum(b.d) - dayNum(a.d);
    if (days > 10) out.push({ code: "gap", d: b.d, from: a.d, detail: `${a.d} → ${b.d} (${days})` });
    const ratio = p.splits.filter((s) => s.d > a.d && s.d <= b.d).reduce((x, s) => x * s.ratio, 1), paid = p.dists.filter((s) => s.d > a.d && s.d <= b.d).reduce((x, s) => x + s.perUnit, 0);
    const move = (b.nav * ratio + paid) / a.nav - 1;
    if (Math.abs(move) > 0.2) out.push({ code: "jump", d: b.d, from: a.d, detail: `${b.d}: ${(move * 100).toFixed(1)}%` });
  }
  return out;
}

const bool = (v: Cell) => (/^(y|yes|ya|true|1|shariah|syariah)$/i.test(String(v ?? "").trim()) ? true : /^(n|no|tidak|false|0|conventional|konvensional)$/i.test(String(v ?? "").trim()) ? false : null);
const url = (v: Cell) => { const s = String(v ?? "").trim(); return /^https:\/\/\S+$/i.test(s) ? s : null; };
const text = (v: Cell) => String(v ?? "").trim().slice(0, 2000) || null;
const oneOf = <T extends string>(v: Cell, o: readonly T[]) => o.find((x) => x === norm(v)) ?? null;
export const ASSETS = ["equity", "balanced", "mixed", "fixed", "sukuk", "money"] as const satisfies readonly AssetClass[];
export const REGIONS = ["my", "global", "apac", "us", "china"] as const satisfies readonly Region[];
const within = (v: Cell, lo: number, hi: number) => { const n = parseNumber(v); return n !== null && n >= lo && n <= hi ? n : null; };

export const FUND_COLUMNS = ["name", "code", "isin", "share_class", "provider", "manager", "objective", "asset_class", "region", "technology", "shariah", "risk", "launch_date", "currency", "size_million", "size_date", "management_fee", "trustee_fee", "sales_charge", "benchmark", "fact_sheet_url", "phs_url", "phs_date", "source_url"] as const;
export type FundRow = { row: number; fund: Partial<Fund> & { name: string; provider: string } };
export function checkFunds(table: Table): { rows: FundRow[]; issues: Issue[]; total: number } {
  const issues: Issue[] = [], rows: FundRow[] = [];
  const head = (table[0] ?? []).map((c) => norm(c).replace(/ /g, "_")), at = (r: Cell[], k: (typeof FUND_COLUMNS)[number]) => { const i = head.indexOf(k); return i < 0 ? null : r[i]; };
  if (!head.includes("name") || !head.includes("provider")) return { rows, total: 0, issues: [{ level: "error", row: null, code: "columns", detail: "name, provider" }] };
  const seen = new Set<string>();
  table.slice(1).forEach((r, i) => {
    const row = i + 2, name = text(at(r, "name")), provider = text(at(r, "provider"));
    if (!name || !provider) return issues.push({ level: "error", row, code: "columns", detail: "name, provider" });
    const key = (name + "|" + (text(at(r, "share_class")) ?? "")).toLowerCase();
    if (seen.has(key)) return issues.push({ level: "error", row, code: "dup-file", detail: name });
    seen.add(key);
    for (const k of ["launch_date", "size_date", "phs_date"] as const) if (text(at(r, k)) && !parseDate(at(r, k))) issues.push({ level: "warning", row, code: "date", detail: `${k}: ${at(r, k)}` });
    for (const k of ["risk", "size_million", "management_fee", "trustee_fee", "sales_charge"] as const) if (text(at(r, k)) && parseNumber(at(r, k)) === null) issues.push({ level: "warning", row, code: "number", detail: `${k}: ${at(r, k)}` });
    const all: Partial<Fund> = {
      code: text(at(r, "code")), isin: text(at(r, "isin")), shareClass: text(at(r, "share_class")), manager: text(at(r, "manager")), objective: text(at(r, "objective")), assetClass: oneOf(at(r, "asset_class"), ASSETS), region: oneOf(at(r, "region"), REGIONS), technology: bool(at(r, "technology")) ?? undefined,
      shariah: bool(at(r, "shariah")), risk: within(at(r, "risk"), 1, 5), launchDate: parseDate(at(r, "launch_date")), currency: text(at(r, "currency"))?.toUpperCase() ?? undefined, sizeM: within(at(r, "size_million"), 0, 1e7), sizeDate: parseDate(at(r, "size_date")), mgmtFee: within(at(r, "management_fee"), 0, 10), trusteeFee: within(at(r, "trustee_fee"), 0, 5), salesCharge: within(at(r, "sales_charge"), 0, 10),
      benchmarkName: text(at(r, "benchmark")), factSheetUrl: url(at(r, "fact_sheet_url")), phsUrl: url(at(r, "phs_url")), phsDate: parseDate(at(r, "phs_date")), sourceUrl: url(at(r, "source_url")),
    };
    // Empty cells leave what is already stored alone.
    rows.push({ row, fund: { ...(Object.fromEntries(Object.entries(all).filter(([, v]) => v !== null && v !== undefined)) as Partial<Fund>), name, provider } });
  });
  return { rows, issues, total: rows.length + issues.filter((x) => x.level === "error").length };
}

const q = (v: unknown) => { let s = v === null || v === undefined ? "" : String(v); if (/^[=+@]|^-(?!\d)/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export const toCsv = (rows: unknown[][]) => "\uFEFF" + rows.map((r) => r.map(q).join(",")).join("\r\n") + "\r\n";

export const TEMPLATES: Record<Kind | "bulk", unknown[][]> = {
  nav: [["date", "nav"], ["2024-01-02", "0.2500"], ["2024-01-03", "0.2512"]],
  dist: [["date", "distribution per unit"], ["2024-05-31", "0.0100"]],
  split: [["date", "ratio"], ["2024-06-15", "2"]],
  bulk: [["fund code", "date", "nav"], ["EXF", "2024-01-02", "0.2500"], ["EXF", "2024-01-03", "0.2512"]],
  fund: [[...FUND_COLUMNS], ["Example Fund (replace this row)", "EXF", "", "MYR", "Example Provider", "", "", "equity", "my", "no", "yes", 4, "2010-01-04", "MYR", 100, "2024-12-31", 1.5, 0.06, 5.5, "Example Index", "", "", ""]],
};

const FUND_KEYS = ["fund", "fund code", "code", "isin", "fund name", "dana", "kod dana", "kod", "nama dana"];
/** Splits a file covering many funds. Other funds' rows become blank, so row numbers in messages still match the file. */
export function byFund(table: Table, funds: Fund[]): { groups: { fund: Fund; table: Table }[]; unknown: { row: number; name: string }[]; hasColumn: boolean } {
  const h = table.findIndex((r) => r.some((c) => FUND_KEYS.includes(norm(c))) && r.some((c) => ALIAS.date.includes(norm(c))));
  if (h < 0) return { groups: [], unknown: [], hasColumn: false };
  const col = table[h].findIndex((c) => FUND_KEYS.includes(norm(c))), groups = new Map<string, { fund: Fund; table: Table }>(), unknown: { row: number; name: string }[] = [];
  table.slice(h + 1).forEach((r, i) => {
    const key = norm(r[col]);
    if (!key) return;
    const hits = funds.filter((f) => [f.code, f.isin, f.name].some((x) => x && norm(x) === key));
    // Two share classes with one name cannot be told apart, so neither is guessed.
    if (hits.length !== 1) return unknown.push({ row: h + i + 2, name: String(r[col]) });
    let g = groups.get(hits[0].id);
    if (!g) { g = { fund: hits[0], table: table.map((x, j) => (j === h ? x : [])) }; groups.set(hits[0].id, g); }
    g.table[h + 1 + i] = r;
  });
  return { groups: [...groups.values()], unknown, hasColumn: true };
}
export const blocking = (i: Issue) => i.level === "error" && ["columns", "sen", "dup-file"].includes(i.code);
/** Adds the checked rows to what is stored. Changed values are only replaced when asked. */
export function merge(old: Prices | undefined, fundId: string, kind: "nav" | "dist" | "split", rows: Parsed["rows"], replace: boolean): Prices {
  const p: Prices = old ? { ...old } : { fundId, nav: [], dists: [], splits: [] }, use = rows.filter((r) => r.state === "new" || (replace && r.state === "changed")), sort = <T extends { d: string }>(m: Map<string, T>) => [...m.values()].sort((a, b) => (a.d < b.d ? -1 : 1));
  if (kind === "nav") p.nav = sort(new Map([...p.nav, ...use.map((r) => ({ d: r.d, nav: r.v }))].map((x) => [x.d, x])));
  else if (kind === "dist") p.dists = sort(new Map([...p.dists, ...use.map((r) => ({ d: r.d, perUnit: r.v }))].map((x) => [x.d, x])));
  else p.splits = sort(new Map([...p.splits, ...use.map((r) => ({ d: r.d, ratio: r.v }))].map((x) => [x.d, x])));
  return p;
}
