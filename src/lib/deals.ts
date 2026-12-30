import "server-only";
import { readDeal, type Deal } from "./deal";
import { RADAR_STATES } from "./market";
import type { Rules } from "./grading";
import { getProfile, requireUser } from "./supabase/server";

/** Graded ads that are still open, the best first. Practice mode never shows them. */
export async function keptDeals(also?: string): Promise<Deal[]> {
  const { supabase } = await requireUser();
  if ((await getProfile()).demo_mode) return [];
  const open = () => supabase.from("deal_grades").select("*").is("gone_at", null);
  const [saved, best, one] = await Promise.all([
    open().eq("saved", true).order("analysed_at", { ascending: false }).limit(100),
    open().gt("posted_at", new Date(Date.now() - 90 * 864e5).toISOString()).order("grade").order("sale_discount", { ascending: false, nullsFirst: false }).limit(200),
    also ? supabase.from("deal_grades").select("*").eq("id", also) : null,
  ]);
  const error = saved.error ?? best.error ?? one?.error;
  if (error) throw new Error(error.message);
  return [...new Map([...(one?.data ?? []), ...saved.data!, ...best.data!].map((r) => [r.id, r])).values()].map(readDeal);
}

/** Grade A homes inside the radar's limits. The same home from two agents is shown once. */
export async function radarDeals(rules: Rules, state?: string, group?: string) {
  const { supabase } = await requireUser();
  let query = supabase.from("deal_grades").select("*").is("gone_at", null).eq("grade", "A").gte("sale_discount", rules.radarMin).lte("price", rules.radarMax).in("state", state ? [state] : [...RADAR_STATES])
    .gt("posted_at", new Date(Date.now() - 90 * 864e5).toISOString()).order("sale_discount", { ascending: false }).limit(100);
  // Grades compare flats and condos together, the radar lists them apart
  const tall = group === "Flat" || group === "Condo / apartment";
  if (group) query = query.eq("market_type", tall ? "High-rise" : group);
  if (tall) query = group === "Flat" ? query.eq("facts->>category", "Flat") : query.neq("facts->>category", "Flat");
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  const seen = new Set<string>();
  return data.filter((r) => { const k = r.project_key ? `${r.project_key}|${r.price}` : r.id; return seen.has(k) ? false : seen.add(k); }).map(readDeal);
}

type Kind = "grade_a" | "upgraded" | "drop" | "cheapest";
export async function dealAlerts() {
  const { supabase } = await requireUser();
  if ((await getProfile()).demo_mode) return [];
  const { data, error } = await supabase.from("deal_alerts").select("kind, deal_id, created_at, deal_grades!inner(title, price, last_price, sale_discount, gone_at)").is("read_at", null).is("deal_grades.gone_at", null).order("created_at", { ascending: false }).limit(200);
  if (error) throw new Error(error.message);
  const by = new Map<string, { id: string; title: string; price: number; was: number | null; discount: number | null; kinds: Kind[] }>();
  for (const a of data) {
    const g = a.deal_grades, d = by.get(a.deal_id) ?? { id: a.deal_id, title: g.title, price: g.price, was: g.last_price && g.last_price > g.price ? g.last_price : null, discount: g.sale_discount, kinds: [] };
    if (!d.kinds.includes(a.kind as Kind)) d.kinds.push(a.kind as Kind);
    by.set(a.deal_id, d);
  }
  return [...by.values()];
}
