// A graded ad as it is kept: its facts, link, price history and result. Never its wording, photos or phone number.
import type { Database } from "./database.types.ts";
import { groupOf, nameOf, type Analysis, type Graded, type Letter, type Track, type Unit } from "./grading.ts";
import type { Hit } from "./telegram-live.ts";

export type DealRow = Database["public"]["Tables"]["deal_grades"]["Row"];
export const TRACKED = "id, unit_key, saved, own_grade, first_price, last_price, drops, first_posted, prev_grade, last_grade, grade, analysed_at" as const;
export type DealTrack = Track & Pick<DealRow, "id" | "unit_key" | "saved" | "last_grade" | "grade" | "analysed_at"> & { own_grade: Letter | null };
export type Deal = Graded & { track?: DealTrack | null };

const KEPT = ["title", "price", "rent", "facts", "area", "date", "channel", "url", "missing", "kind", "ask", "category", "more"] as const;
/** What is sent to be kept. */
export function dealRow(h: Hit, a: Analysis, unit: Unit | undefined) {
  return {
    unit_key: unit?.key ?? h.key, project_key: h.ask ? `${h.ask.state}|${nameOf(h)}`.replace(/.*\|$/, "") : "", url: h.url, title: h.title.slice(0, 300) || "Untitled", state: h.ask?.state ?? null, market_type: h.ask ? groupOf(h.ask.category, h.ask.storeys) : null,
    price: h.price!, posted_at: new Date(h.date * 1000).toISOString(), grade: a.grade, confidence: a.confidence, sale_value: a.sale?.value ?? null, ask_median: a.ask?.median ?? null, sale_discount: a.sale?.discount ?? null, ask_discount: a.ask?.discount ?? null,
    cheapest: a.cheapest, single: h.more.single, facts: Object.fromEntries(KEPT.map((k) => [k, h[k]])), earlier: (unit?.earlier ?? []).slice(-20), analysis: a,
  };
}
export function readDeal(r: DealRow): Deal {
  const hit = { ...(r.facts as unknown as Hit), key: r.unit_key, copies: 0 }, own = r.own_grade as Letter | null;
  return { hit, a: r.analysis as unknown as Analysis, own, track: { ...r, own_grade: own } };
}
/** An ad that can be graded at all: for sale, with a price and a place. */
export const gradable = (h: Hit) => Boolean(h.ask && !h.rent && h.price);
