// The BMV radar over the owner's own Telegram: reads what a search finds, and sorts it by how far the price is below completed sales.
import { RADAR_STATES } from "./market.ts";
import type { Valuation } from "./radar.ts";
import { type Hit, type LiveResults, planSearch, type Plan } from "./telegram-live.ts";

/** Without a place, the words agents use when they advertise a sale. */
const BROAD = ["below market", "bawah market", "bmv", "urgent sale", "for sale", "untuk dijual"];
export type Band = { min: number; most: number; max: number };
export type Estimate = Pick<Valuation, "value" | "n" | "scope" | "discount" | "confidence" | "reason">;
export type Found = Hit & { sale: Estimate };

export function planRadar(q: string, band: Band): Plan {
  const plan = planSearch(q), f = plan.intent.filters;
  if (f.txn === "For Rent") throw new Error("The radar compares sale prices only. Remove the rent words.");
  f.txn = "For Sale"; f.price_max = Math.min(f.price_max ?? band.max, band.max);
  return { ...plan, queries: plan.queries.length ? plan.queries : BROAD };
}

/** Ads with enough in them to be compared. A sale below RM30,000 is a deposit, a rent or a mistake. */
export const comparable = (r: LiveResults) => [...r.good, ...r.check].filter((h) => h.ask && h.ask.asking_price >= 30_000 && (RADAR_STATES as readonly string[]).includes(h.ask.state) && !h.missing.some((m) => /only mentioned/.test(m)));

/** Lower bounds of the grades, deepest first. The last one starts where the radar does. */
const GRADES = [50, 40, 30, 20, 10];
export type Grade = { from: number; label: string; hits: Found[] };

/** Every ad inside the range, graded by how far below completed sales it is. Lower than the range is nearly always a mistake, so it is only counted. */
export function gradeFound(hits: Hit[], sales: Map<string, Estimate>, band: Band) {
  const all: Found[] = [];
  let compared = 0, beyond = 0;
  const not = { type: 0, size: 0, sales: 0 }; // why the others could not be compared
  for (const h of hits) {
    const sale = sales.get(h.key), d = sale?.discount;
    if (!sale || sale.value === null || d == null) { if (sale) not[sale.reason === "Type" ? "type" : sale.reason === "Size" ? "size" : "sales"]++; continue; }
    compared++;
    if (d > band.most) beyond++; else if (d >= band.min) all.push({ ...h, sale });
  }
  all.sort((a, b) => b.sale.discount! - a.sale.discount!);
  const grades = GRADES.map((g, i): Grade => {
    const from = Math.max(g, band.min), to = i ? GRADES[i - 1] : band.most;
    return { from, label: `${from}% to ${to}%`, hits: all.filter((h) => h.sale.discount! >= g && (i === 0 || h.sale.discount! < to)) };
  });
  return { grades, total: all.length, compared, beyond, not };
}

const key = (s: string | null) => (s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
const LANDED = /terrace|semi|bungalow/i;
const FILLER = /\b(condo(minium)?s?|apartments?|apartmen|pangsapuri|serviced?|residences?|residensi|flats?|studio|soho|units?|for|sale|sell|wts|untuk|di|jual|dijual|jualan|hot|deal|below|market|value|bmv|cheap(est)?|murah|urgent|freehold|leasehold|fully|partly|partially|furnished|renovated|corner|lot|low|high|floor|level|bumi|non|open|new|good|condition|nice|view|full|loan|bilik|rooms?|bedrooms?|bathrooms?|sqft|sf|rm|in|at|near|dekat|with|and|the|brand|ready|move|vacant|tenanted)\b/g;
/** The project an ad is about: as labelled, or the title without the area, the type and sales talk. Empty when nothing certain is left. */
function project(a: NonNullable<Hit["ask"]>) {
  if (a.project_name) return key(a.project_name);
  const words = (s: string | null) => (s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const place = [a.area, a.city, a.state].map(words).filter(Boolean);
  const left = place.reduce((t, w) => t.replaceAll(` ${w} `, "  "), ` ${words(a.title)} `).replace(FILLER, " ").replace(/\b\d\S*/g, " ");
  const name = key(left);
  return name.length >= 5 ? name : "";
}
/** What other ads in the same scan ask for a similar home: same area and type for landed homes, same project for the rest. Needs three others. */
export function othersAsk(hits: Hit[]) {
  const out = new Map<string, { value: number; n: number }>();
  const rows = hits.flatMap(({ key: id, ask: a, kind }) => {
    if (!a?.category) return [];
    const landed = LANDED.test(a.category), size = landed ? a.land_sqft : a.built_up_sqft, place = landed ? key(a.area) : project(a);
    return size && size >= 200 && place ? [{ id, size, price: a.asking_price, group: `${kind}|${a.state}|${place}|${landed ? `${a.category}|${a.tenure ?? ""}` : key(a.area)}` }] : [];
  });
  for (const r of rows) {
    const per = rows.filter((x) => x.id !== r.id && x.group === r.group && x.size >= r.size * 0.8 && x.size <= r.size * 1.2).map((x) => x.price / x.size).sort((a, b) => a - b);
    if (per.length < 3) continue;
    const m = per.length >> 1, mid = per.length % 2 ? per[m] : (per[m - 1] + per[m]) / 2;
    out.set(r.id, { value: Math.round((mid * r.size) / 1000) * 1000, n: per.length });
  }
  return out;
}
