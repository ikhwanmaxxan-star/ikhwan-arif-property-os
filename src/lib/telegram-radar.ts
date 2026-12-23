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

export function sortFound(hits: Hit[], sales: Map<string, Estimate>, band: Band) {
  const out = { fit: [] as Found[], check: [] as Found[], compared: 0 };
  for (const h of hits) {
    const sale = sales.get(h.key), d = sale?.discount;
    if (!sale || sale.value === null || d == null) continue;
    out.compared++;
    if (d >= band.min) out[d > band.most || sale.confidence === "Low" ? "check" : "fit"].push({ ...h, sale });
  }
  for (const l of [out.fit, out.check]) l.sort((a, b) => b.sale.discount! - a.sale.discount!);
  return out;
}
