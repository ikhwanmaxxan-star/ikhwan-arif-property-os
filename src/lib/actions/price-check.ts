"use server";

import { z } from "zod";
import { MOST_SOLD, pricePlan, SOLD_MONTHS, soldTypes, type Sold } from "@/lib/price-check";
import { requireUser } from "@/lib/supabase/server";
import type { Result } from "@/lib/types";
import { dbFail, fail } from "./helpers";

/** What homes in the searched place sold for. Nothing is stored. */
export async function soldFor(input: unknown): Promise<Result<Sold | null>> {
  const q = z.string().trim().min(1).max(200).safeParse(input);
  if (!q.success) return fail("Type a place to compare its prices.");
  const plan = pricePlan(q.data);
  if (!plan) return { ok: true, data: null };
  const { supabase } = await requireUser(), since = new Date();
  since.setMonth(since.getMonth() - SOLD_MONTHS);
  const { data, error } = await supabase.from("market_records").select("category, storeys, price, dated, state").eq("source", "Transaction").gte("dated", since.toISOString().slice(0, 10)).or(plan.or).order("dated", { ascending: false }).limit(MOST_SOLD);
  return error ? dbFail("soldFor", error) : { ok: true, data: soldTypes(data, plan.wanted) };
}
