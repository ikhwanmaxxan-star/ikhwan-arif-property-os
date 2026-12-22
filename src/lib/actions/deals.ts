"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { scoreListing, type Candidate, type Criteria } from "@/lib/buyer";
import type { Json } from "@/lib/database.types";
import { requireUser } from "@/lib/supabase/server";
import type { Result } from "@/lib/types";
import { uuid } from "@/lib/validation";
import { dbFail, fail } from "./helpers";

type Queue = { left: number; at?: string; items: { kind: "wanted" | "lead"; id: string; criteria: Criteria; rows: Candidate[] }[] };

/** Matches the next few requirements with listings they have not seen. The caller repeats it until nothing is left. */
export async function findDeals(): Promise<Result<{ left: number; checked: number; found: number }>> {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("deal_queue");
  if (error) return dbFail("findDeals", error);
  const q = data as unknown as Queue;
  if (!q.items.length) return { ok: true, data: { left: 0, checked: 0, found: 0 } };
  const deals = q.items.flatMap((i) => i.rows.flatMap((l) => {
    const { score, group } = scoreListing(l, i.criteria);
    return score ? [{ [i.kind === "wanted" ? "wanted_id" : "lead_id"]: i.id, listing_id: l.id, score, grp: group === "alternative" ? "fair" : group }] : [];
  }));
  const saved = await supabase.rpc("save_deals", { p_at: q.at!, p_items: q.items.map(({ kind, id }) => ({ kind, id })), p_deals: deals as unknown as Json });
  if (saved.error) return dbFail("findDeals", saved.error);
  return { ok: true, data: { left: q.left, checked: q.items.length, found: deals.length } };
}

const status = z.enum(["New", "Saved", "Contacted", "Closed", "Hidden"]);
export async function setDealStatus(id: string, to: string): Promise<Result> {
  const s = status.safeParse(to);
  if (!uuid.safeParse(id).success || !s.success) return fail("Opportunity not found.");
  const { supabase } = await requireUser();
  const { error } = await supabase.from("deals").update({ status: s.data, updated_at: new Date().toISOString() }).eq("id", id).select("id").single();
  if (error) return dbFail("setDealStatus", error);
  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}

export async function deleteWanted(id: string): Promise<Result> {
  if (!uuid.safeParse(id).success) return fail("Post not found.");
  const { supabase } = await requireUser();
  const { error } = await supabase.from("wanted_posts").delete().eq("id", id);
  if (error) return dbFail("deleteWanted", error);
  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}

const message = z.string().trim().max(1000, "Use at most 1,000 characters").transform((v) => v || null);
const templates = z.object({ wa_listing: message, wa_buyer: message });
export async function saveWaTemplates(input: unknown): Promise<Result> {
  const p = templates.safeParse(input);
  if (!p.success) return fail("Use at most 1,000 characters in each message.");
  const { supabase, user } = await requireUser();
  const { error } = await supabase.from("users").update(p.data).eq("id", user.id).select("id").single();
  if (error) return dbFail("saveWaTemplates", error);
  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}
