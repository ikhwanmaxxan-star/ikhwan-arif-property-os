"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { readRules, RULE_FIELDS, rulesProblem, type Market, type Rules } from "@/lib/grading";
import { readDeal, TRACKED, type Deal, type DealTrack } from "@/lib/deal";
import { getProfile, requireUser } from "@/lib/supabase/server";
import type { Result } from "@/lib/types";
import { uuid } from "@/lib/validation";
import { dbFail, fail } from "./helpers";

const text = z.string().max(300).nullable(), size = z.number().min(0).max(1e9).nullable(), money = z.number().positive().max(1e9);
const ads = z.array(z.object({ title: z.string().max(300), project_name: text, area: text, city: text, state: z.string().max(60), category: text, storeys: z.number().min(0).max(99).nullable(), tenure: text, built_up_sqft: size, land_sqft: size, asking_price: money, source_url: text })).min(1).max(25);

/** What similar homes sold for, and what portals ask for them. Nothing is stored. */
export async function marketFor(input: unknown): Promise<Result<Market[]>> {
  const p = ads.safeParse(input);
  if (!p.success) return fail("These ads could not be compared.");
  const { supabase } = await requireUser(), rules = readRules((await getProfile()).grade_rules);
  const { data, error } = await supabase.rpc("deal_market", { p_rows: p.data, p_ads_days: rules.days, p_tol: rules.size / 100 });
  return error ? dbFail("marketFor", error) : { ok: true, data: data as unknown as Market[] };
}

const num = z.number().finite().nullable(), day = z.iso.date(), link = z.string().max(600).regex(/^https?:\/\/\S+$/i).nullable();
const row = z.object({
  unit_key: z.string().min(3).max(80), project_key: z.string().max(200), url: z.string().max(300).regex(/^https:\/\/t\.me\//i).nullable(), title: z.string().trim().min(1).max(300), state: z.string().max(60).nullable(), market_type: z.string().max(60).nullable(),
  price: money, posted_at: z.iso.datetime(), grade: z.enum(["A", "B", "C", "U"]), confidence: z.enum(["High", "Medium", "Low"]), sale_value: num, ask_median: num, sale_discount: num, ask_discount: num, cheapest: z.boolean(), single: z.boolean(),
  facts: z.record(z.string(), z.unknown()), earlier: z.array(z.object({ dated: day, price: money })).max(20),
  analysis: z.looseObject({ sales: z.array(z.looseObject({ url: link })).max(40), ads: z.array(z.looseObject({ url: link })).max(60) }),
});
/** Keeps the result of up to 25 ads and gives back their price history. An edited post keeps its place even when its words changed. */
export async function saveGrades(input: unknown): Promise<Result<DealTrack[]>> {
  const p = z.array(row).min(1).max(25).safeParse(input);
  if (!p.success) return fail("These results could not be kept.");
  const { supabase } = await requireUser(), rules = readRules((await getProfile()).grade_rules);
  const links = p.data.flatMap((r) => (r.single && r.url ? [r.url] : []));
  const was = links.length ? await supabase.from("deal_grades").select("unit_key, url").in("url", links) : { data: [], error: null };
  if (was.error) return dbFail("saveGrades", was.error);
  const taken = new Set<string>(), asked = new Map<string, string>();
  const rows = p.data.flatMap(({ single, ...r }) => {
    const key = (single && was.data.find((x) => x.url === r.url)?.unit_key) || r.unit_key;
    if (taken.has(key)) return [];
    taken.add(key); asked.set(key, r.unit_key);
    return [{ ...r, unit_key: key }];
  });
  const { error } = await supabase.rpc("save_deals", { p_rows: rows as never, p_drop: rules.drop, p_max: rules.radarMax });
  if (error) return dbFail("saveGrades", error);
  const { data, error: e } = await supabase.from("deal_grades").select(TRACKED).in("unit_key", [...taken]);
  return e ? dbFail("saveGrades", e) : { ok: true, data: (data as unknown as DealTrack[]).map((d) => ({ ...d, unit_key: asked.get(d.unit_key) ?? d.unit_key })) };
}

/** Homes whose posts now say sold or booked leave the lists. */
export async function closeDeals(urls: unknown): Promise<Result> {
  const p = z.array(z.string().max(300)).max(500).safeParse(urls);
  if (!p.success) return fail("These links could not be read.");
  const { supabase } = await requireUser();
  for (let i = 0; i < p.data.length; i += 100) {
    const { error } = await supabase.from("deal_grades").update({ gone_at: new Date().toISOString() }).in("url", p.data.slice(i, i + 100)).is("gone_at", null);
    if (error) return dbFail("closeDeals", error);
  }
  return { ok: true, data: undefined };
}

export async function keepDeal(id: string, saved: boolean): Promise<Result> {
  if (!uuid.safeParse(id).success) return fail("This ad was not found.");
  const { supabase } = await requireUser();
  const { error } = await supabase.from("deal_grades").update({ saved: Boolean(saved) }).eq("id", id).select("id").single();
  return error ? dbFail("keepDeal", error) : { ok: true, data: undefined };
}
/** A person's own grade, for an ad the figures cannot grade. Alerts and the radar never use it. */
export async function gradeByHand(id: string, grade: "A" | "B" | "C" | null): Promise<Result> {
  if (!uuid.safeParse(id).success || ![null, "A", "B", "C"].includes(grade)) return fail("Choose a grade.");
  const { supabase } = await requireUser();
  const { error } = await supabase.from("deal_grades").update({ own_grade: grade }).eq("id", id).select("id").single();
  return error ? dbFail("gradeByHand", error) : { ok: true, data: undefined };
}

export type HistoryRow = { dated: string; price: number; grade: string | null; confidence: string | null };
export async function dealHistory(id: string): Promise<Result<HistoryRow[]>> {
  if (!uuid.safeParse(id).success) return fail("This ad was not found.");
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("deal_history").select("dated, price, grade, confidence").eq("deal_id", id).order("dated").order("created_at").limit(200);
  return error ? dbFail("dealHistory", error) : { ok: true, data };
}

/** Ads graded more than a day ago, the best first, so they can be compared again. */
export async function staleDeals(): Promise<Result<Deal[]>> {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("deal_grades").select("*").is("gone_at", null).lt("analysed_at", new Date(Date.now() - 20 * 3600e3).toISOString()).gt("posted_at", new Date(Date.now() - 90 * 864e5).toISOString())
    .order("saved", { ascending: false }).order("grade").order("analysed_at").limit(60);
  return error ? dbFail("staleDeals", error) : { ok: true, data: data.map(readDeal) };
}

export async function readDealAlerts(): Promise<Result> {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("deal_alerts").update({ read_at: new Date().toISOString() }).is("read_at", null);
  if (error) return dbFail("readDealAlerts", error);
  revalidatePath("/alerts");
  return { ok: true, data: undefined };
}

/** Saves the limits, or goes back to the usual ones. */
export async function saveRules(input: Record<string, unknown> | null): Promise<Result> {
  let rules: Rules | null = null;
  if (input) {
    const errors: Record<string, string> = {}, r = {} as Rules;
    for (const f of RULE_FIELDS) {
      const raw = String(input[f.key] ?? "").replace(/,/g, "").trim(), n = Number(raw);
      if (!raw || !Number.isFinite(n) || n < f.min || n > f.max || (f.whole && !Number.isInteger(n))) errors[f.key] = `Enter ${f.whole ? "a whole number" : "a number"} from ${f.min.toLocaleString("en-MY")} to ${f.max.toLocaleString("en-MY")}`;
      r[f.key] = n;
    }
    const wrong = Object.keys(errors).length ? null : rulesProblem(r);
    if (wrong) errors[wrong] = /Sale|Ask/.test(wrong) ? "Grade A cannot be easier to reach than Grade B" : "High confidence cannot need fewer than Medium";
    if (Object.keys(errors).length) return fail("Please check the highlighted fields.", errors);
    rules = r;
  }
  const { supabase, user } = await requireUser();
  const { error } = await supabase.from("users").update({ grade_rules: rules }).eq("id", user.id);
  if (error) return dbFail("saveRules", error);
  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}
