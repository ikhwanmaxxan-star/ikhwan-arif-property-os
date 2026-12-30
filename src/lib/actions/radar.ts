"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { AREAS } from "@/lib/listing-text";
import { MASTER_CATEGORIES } from "@/lib/constants";
import { FLIP_FIELDS } from "@/lib/flip";
import { RADAR_STATES, today, type MarketRow } from "@/lib/market";
import { MOST_PRICES } from "@/lib/typed-prices";
import { requireUser } from "@/lib/supabase/server";
import type { Estimate } from "@/lib/telegram-radar";
import type { Result } from "@/lib/types";
import { uuid } from "@/lib/validation";
import { dbFail, fail, invalid } from "./helpers";

/** Estimates the next few listings. The caller repeats it until nothing is left. */
export async function valueListings(): Promise<Result<{ left: number; checked: number }>> {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("value_listings");
  return error ? dbFail("valueListings", error) : { ok: true, data: data as { left: number; checked: number } };
}

const fact = z.string().max(300).nullable(), amount = z.number().min(0).max(1e9).nullable();
const ads = z.array(z.object({ title: z.string().max(300), project_name: fact, area: fact, city: fact, state: z.enum(RADAR_STATES), category: fact, storeys: z.number().min(0).max(99).nullable(), tenure: fact, built_up_sqft: amount, land_sqft: amount, asking_price: z.number().positive().max(1e9) })).min(1).max(25);
/** Compares ads that are only being looked at. They are not stored. */
export async function estimateAds(input: unknown): Promise<Result<Estimate[]>> {
  const p = ads.safeParse(input);
  if (!p.success) return fail("These ads could not be compared.");
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("estimate_ads", { p_rows: p.data });
  return error ? dbFail("estimateAds", error) : { ok: true, data: data as unknown as Estimate[] };
}

const text = (max: number) => z.string().trim().max(max).nullable(), size = z.number().positive().max(1e9).nullable();
const row = z.object({
  source: z.enum(["Transaction", "Asking"]), source_name: z.string().trim().min(2).max(160), source_url: z.string().max(600).regex(/^https?:\/\/\S+$/i).nullable(), source_key: z.string().min(3).max(100), category: z.enum(MASTER_CATEGORIES), storeys: z.number().min(1).max(9).nullable(),
  scheme: text(200), road: text(200), area: text(120), district: text(120), state: z.enum(RADAR_STATES), tenure: z.enum(["Freehold", "Leasehold"]).nullable(), land_sqft: size, built_up_sqft: size, floor_level: text(30),
  price: z.number().min(10_000).max(1e9), dated: z.iso.date(),
}) satisfies z.ZodType<MarketRow>;

export async function startMarketImport(file: string, sourceName: string): Promise<Result<{ id: string }>> {
  const p = z.object({ file_name: z.string().trim().min(1).max(200), source_channel: z.string().trim().min(2).max(160) }).safeParse({ file_name: file, source_channel: sourceName });
  if (!p.success) return fail("Write where the data comes from.");
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("import_jobs").insert({ ...p.data, kind: "Market Data" }).select("id").single();
  return error ? dbFail("startMarketImport", error) : { ok: true, data };
}

/** Checks every row again on the server. Safe to repeat: a record that is already there is skipped. */
export async function importMarket(job: string, rows: unknown): Promise<Result<{ added: number }>> {
  const list = z.array(z.unknown()).min(1).max(500).safeParse(rows);
  if (!uuid.safeParse(job).success || !list.success) return fail("This part of the file could not be read.");
  const now = today(), good = list.data.flatMap((x) => { const p = row.safeParse(x); return p.success && p.data.dated <= now ? [p.data] : []; });
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("import_market", { p_job: job, p_rows: good, p_failed: list.data.length - good.length });
  return error ? dbFail("importMarket", error) : { ok: true, data: { added: data } };
}

const optional = z.string().trim().max(200).transform((v) => v || null);
const num = z.string().trim().transform((v) => (v ? Number(v.replace(/,/g, "")) : null)).pipe(z.number("Enter a number").positive("Enter a number above 0").max(1e9).nullable());
const one = z.object({
  source: z.enum(["Transaction", "Asking"]), source_name: z.string().trim().min(2, "Write where the price comes from").max(160), category: z.enum(MASTER_CATEGORIES, "Choose a type"), state: z.enum(RADAR_STATES, "Choose a state"), scheme: optional, area: optional,
  price: num.refine((v) => v !== null && v >= 10_000, "Enter the price in RM"), built_up_sqft: num, land_sqft: num, tenure: z.enum(["", "Freehold", "Leasehold"]).transform((v) => v || null),
  dated: z.iso.date("Choose a date").refine((d) => d <= today() && d >= "1990-01-01", "Choose a date in the past"), source_url: optional.refine((v) => !v || /^https?:\/\/\S+$/i.test(v), "Paste the whole link, starting with https://"),
}).refine((v) => v.scheme || v.area, { path: ["scheme"], message: "Enter a project or an area" }).refine((v) => v.built_up_sqft || v.land_sqft, { path: ["built_up_sqft"], message: "Enter at least one size" });

/** One price the owner looked up and typed in. */
export async function addMarketRecord(input: unknown): Promise<Result> {
  const p = one.safeParse(input);
  if (!p.success) return invalid(p.error);
  const v = p.data, { supabase } = await requireUser();
  const area = Object.keys(AREAS).find((a) => a.toLowerCase() === v.area?.toLowerCase()) ?? v.area;
  const key = v.source_url && v.source === "Asking" ? `u:${v.source_url.toLowerCase()}|${v.price}` : `m:${[v.scheme, area, v.category, v.price, v.built_up_sqft, v.land_sqft, v.dated].join("|").toLowerCase()}`;
  const { error } = await supabase.from("market_records").insert({ ...v, area, price: v.price!, source_key: await shortKey(key) });
  if (error?.code === "23505") return fail("This price is already recorded.");
  if (error) return dbFail("addMarketRecord", error);
  revalidatePath("/radar", "layout");
  return { ok: true, data: undefined };
}
const many = z.object({
  source_name: z.string().trim().min(2, "Choose the site").max(160), scheme: optional, area: optional, category: z.enum(MASTER_CATEGORIES, "The property type is not known"), storeys: z.number().min(1).max(9).nullable(), state: z.enum(RADAR_STATES, "This state is not compared"),
  tenure: z.enum(["Freehold", "Leasehold"]).nullable(), built_up_sqft: size, land_sqft: size, prices: z.array(z.number().min(30_000).max(1e8)).min(1, "Type at least one price").max(MOST_PRICES, `Add up to ${MOST_PRICES} prices at a time`),
}).refine((v) => v.scheme || v.area, { path: ["scheme"], message: "Enter the project" });
/** Asking prices of similar homes that the person read on a site and typed in. One already recorded today is skipped. */
export async function addSeenPrices(input: unknown): Promise<Result<{ added: number }>> {
  const p = many.safeParse(input);
  if (!p.success) return invalid(p.error);
  const { prices, ...v } = p.data, { supabase } = await requireUser(), dated = today();
  const rows = await Promise.all([...new Set(prices)].map(async (price) => ({ ...v, source: "Asking" as const, price, dated, source_key: await shortKey(`m:${[v.scheme, v.area, v.category, price, v.built_up_sqft, v.land_sqft, dated].join("|").toLowerCase()}`) })));
  let added = 0;
  for (const r of rows) {
    const { error } = await supabase.from("market_records").insert(r);
    if (!error) added++; else if (error.code !== "23505") return dbFail("addSeenPrices", error);
  }
  if (added) revalidatePath("/radar", "layout");
  return { ok: true, data: { added } };
}
async function shortKey(s: string) {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  return `k:${Array.from(d, (b) => b.toString(16).padStart(2, "0")).join("")}`;
}

export async function deleteMarketRecord(id: string): Promise<Result> {
  if (!uuid.safeParse(id).success) return fail("Record not found.");
  const { supabase } = await requireUser();
  const { error } = await supabase.from("market_records").delete().eq("id", id);
  if (error) return dbFail("deleteMarketRecord", error);
  revalidatePath("/radar", "layout");
  return { ok: true, data: undefined };
}

/** Removes a file's records with it. */
export async function deleteMarketImport(id: string): Promise<Result> {
  if (!uuid.safeParse(id).success) return fail("Import not found.");
  const { supabase } = await requireUser();
  const { error } = await supabase.from("import_jobs").delete().eq("id", id).eq("kind", "Market Data");
  if (error) return dbFail("deleteMarketImport", error);
  revalidatePath("/radar", "layout");
  return { ok: true, data: undefined };
}

const costs = z.object(Object.fromEntries(FLIP_FIELDS.map((f) => [f.key, z.number().min(0).max(f.max)])));
export async function saveFlipCosts(input: unknown): Promise<Result> {
  const p = costs.safeParse(input);
  if (!p.success) return fail("Check the costs. One of them is outside the allowed range.");
  const { supabase, user } = await requireUser();
  const { error } = await supabase.from("users").update({ flip_costs: p.data }).eq("id", user.id).select("id").single();
  if (error) return dbFail("saveFlipCosts", error);
  revalidatePath("/radar", "layout");
  return { ok: true, data: undefined };
}
