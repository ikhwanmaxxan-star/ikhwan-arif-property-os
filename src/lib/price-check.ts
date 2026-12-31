// Compares what a search is about: what homes there sold for, what the ads ask, and a ready question for a web search.
import { groupOf, median, quarter } from "./grading.ts";
import { formatRM } from "./format.ts";
import { type Hit, planSearch } from "./telegram-live.ts";

export const SOLD_MONTHS = 24, MOST_SOLD = 1000, FEW = 3, MOST_TYPES = 4;
export type SoldRow = { category: string; storeys: number | null; price: number; dated: string; state: string };
export type Middle = { n: number; low: number; mid: number; high: number };
export type SoldType = Middle & { type: string; latest: string };
export type Sold = { types: SoldType[]; state: string; capped: boolean };

/** What to look for in the price records, or null when the search names no place or is about rent. */
export function pricePlan(q: string) {
  const { intent, places, names } = planSearch(q), f = intent.filters;
  const clean = (groups: string[][]) => [...new Set(groups.flat().map((w) => w.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/ +/g, " ").trim()).filter((w) => w.replace(/ /g, "").length >= 4 && !/\d{4}|^(?:taman|bandar|kampung|jalan)$/.test(w)))].slice(0, 12);
  const named = clean(names.length ? names : intent.terms), words = named.length ? named : clean(places);
  if (!words.length || f.txn === "For Rent") return null;
  const types = new Set((f.category ?? []).map((c) => groupOf(c, null)).filter((g): g is string => g !== null));
  const storeys = (g: string) => { const n = { Single: 1, Double: 2, Triple: 3 }[g.split(" ")[0]]; return !n || !g.endsWith("terrace") || ((f.storeys_min ?? 0) <= n + 0.5 && (f.storeys_max ?? 99) >= n); };
  const wanted = (g: string | null): g is string => g !== null && (!f.category?.length || types.has(g)) && storeys(g);
  // Only letters, digits and spaces are left in a word, so it cannot change the filter around it
  const or = words.flatMap((w) => (named.length ? ["scheme"] : ["scheme", "area"]).map((c) => `${c}.ilike."*${w}*"`)).join(",");
  // A budget is left out: it would hide the dearer homes and make every price look normal
  const label = intent.understood.filter((u) => !/RM|^For Sale$|below completed sales/.test(u)).join(" ");
  return { or, wanted, label };
}

const middle = (v: number[]): Middle => ({ n: v.length, low: Math.round(quarter(v, 0.25)), mid: Math.round(median(v)), high: Math.round(quarter(v, 0.75)) });
const byType = <T,>(rows: T[], type: (r: T) => string | null) => { const m = new Map<string, T[]>(); for (const r of rows) { const t = type(r); if (t) m.set(t, [...(m.get(t) ?? []), r]); } return m; };

export function soldTypes(rows: SoldRow[], wanted: (g: string | null) => g is string): Sold {
  const kept = rows.filter((r) => wanted(groupOf(r.category, r.storeys))), states = [...byType(kept, (r) => r.state)].sort((a, b) => b[1].length - a[1].length);
  const types = [...byType(kept, (r) => groupOf(r.category, r.storeys))].map(([type, r]) => ({ type, ...middle(r.map((x) => x.price)), latest: r.map((x) => x.dated).sort().at(-1)! }));
  return { types: types.sort((a, b) => b.n - a.n).slice(0, MOST_TYPES), state: states[0]?.[0] ?? "", capped: rows.length >= MOST_SOLD };
}
export const adTypes = (hits: Hit[]) => new Map([...byType(hits.filter((h) => h.ask && !h.rent && h.price && h.kind === "Subsale"), (h) => groupOf(h.ask!.category, h.ask!.storeys))].map(([t, h]) => [t, middle(h.map((x) => x.price!))]));

/** The question a web search is asked. It holds official sale prices only, never anything read in Telegram. */
export function webQuestion(label: string, sold: Sold | null) {
  const known = sold?.types.filter((t) => t.n >= FEW).map((t) => `${t.type} ${formatRM(t.mid)}`).join(", ");
  return `Cari harga iklan jualan semasa untuk ${label}${sold?.state ? `, ${sold.state}` : ""}, Malaysia di PropertyGuru, iProperty, EdgeProp dan Mudah. Buat jadual: jenis, saiz, harga, tarikh iklan, link. Kira harga tengah ikut jenis dan saiz.${known ? ` Banding dengan harga tengah terjual NAPIC: ${known}.` : ""} Tunjuk yang paling murah. Jangan reka harga.`;
}
export const WEB_SEARCHES = [
  { name: "Google AI", href: (q: string) => `https://www.google.com/search?udm=50&q=${encodeURIComponent(q)}` },
  { name: "Claude", href: (q: string) => `https://claude.ai/new?q=${encodeURIComponent(q)}` },
];
