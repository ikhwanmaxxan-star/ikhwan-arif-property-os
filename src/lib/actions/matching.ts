"use server";

import { revalidatePath } from "next/cache";
import { leadFields, scoreListing, type Candidate, type Criteria, type Match } from "@/lib/buyer";
import { CATEGORIES } from "@/lib/constants";
import { signThumbs } from "@/lib/queries";
import { requireUser } from "@/lib/supabase/server";
import type { Result } from "@/lib/types";
import { buyerSchema, criteriaSchema, uuid } from "@/lib/validation";
import { dbFail, fail, invalid } from "./helpers";

export type MatchRow = Candidate & { thumb: string | null; match: Match };
export type MatchResult = { rows: MatchRow[]; totals: Partial<Record<"pass" | "check" | "near", number>> };

export async function findMatches(input: unknown): Promise<Result<MatchResult>> {
  const p = criteriaSchema.safeParse(input);
  if (!p.success) return fail("Some requirements are not valid. Check the values.");
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("match_buyer", { p: p.data });
  if (error) { dbFail("findMatches", error); return fail("The search did not finish. Please try again."); }
  const r = data as unknown as { rows: Candidate[]; totals: MatchResult["totals"] };
  const rows = (await signThumbs(r.rows)).map((x) => ({ ...x, match: scoreListing(x, p.data as Criteria) }));
  return { ok: true, data: { totals: r.totals, rows: rows.sort((a, b) => b.match.score - a.match.score) } };
}

/** Adds the buyer to WTB Leads, or updates the lead that is open, together with the requirements. */
export async function saveBuyer(id: string | null, input: unknown): Promise<Result<{ id: string }>> {
  if (id !== null && !uuid.safeParse(id).success) return fail("Lead not found.");
  const p = buyerSchema.safeParse(input);
  if (!p.success) return invalid(p.error);
  const { supabase } = await requireUser();
  const { name, phone, message, criteria, timeline, financing } = p.data;
  const rent = criteria.txn === "For Rent";
  const wants = leadFields(criteria as Criteria, CATEGORIES);
  const row = { full_name: name, phone, ...wants, ...(timeline && !rent ? { purchase_timeline: timeline } : {}), ...(financing && !rent ? { financing_status: financing } : {}) };
  const { data, error } = id
    ? await supabase.from("leads").update(row).eq("id", id).select("id").single()
    : await supabase.from("leads").insert({ ...row, category: rent ? "Tenant" : "Buyer", source: "WhatsApp" }).select("id").single();
  if (error?.code === "23505") return fail("This phone number is already saved for another buyer. Open that buyer in WTB Leads and choose Find matches.", { phone: "Already in WTB Leads" });
  if (error) return dbFail("saveBuyer", error);
  const saved = await supabase.from("buyer_searches").upsert({ lead_id: data.id, message, criteria, seen_at: new Date().toISOString(), updated_at: new Date().toISOString() });
  if (saved.error) {
    if (!id) await supabase.from("leads").delete().eq("id", data.id);
    return dbFail("saveBuyer", saved.error);
  }
  revalidatePath("/", "layout");
  return { ok: true, data };
}

export async function setAlerts(leadId: string, on: boolean): Promise<Result> {
  if (!uuid.safeParse(leadId).success) return fail("Lead not found.");
  const { supabase } = await requireUser();
  const { error } = await supabase.from("buyer_searches").update({ alerts: Boolean(on) }).eq("lead_id", leadId).select("lead_id").single();
  if (error) return dbFail("setAlerts", error);
  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}

/** Called once the matches are on screen, so the bell counts only what has not been looked at. */
export async function markSeen(leadId: string): Promise<void> {
  if (!uuid.safeParse(leadId).success) return;
  const { supabase } = await requireUser();
  const { error } = await supabase.from("buyer_searches").update({ seen_at: new Date().toISOString() }).eq("lead_id", leadId);
  if (error) console.error("[markSeen]", error.message);
}

export async function setShortlist(leadId: string, listingId: string, on: boolean): Promise<Result> {
  if (!uuid.safeParse(leadId).success || !uuid.safeParse(listingId).success) return fail("Listing not found.");
  const { supabase } = await requireUser();
  const { error } = on
    ? await supabase.from("buyer_shortlist").upsert({ lead_id: leadId, listing_id: listingId }, { ignoreDuplicates: true })
    : await supabase.from("buyer_shortlist").delete().eq("lead_id", leadId).eq("listing_id", listingId);
  if (error) return dbFail("setShortlist", error);
  for (const p of [`/leads/${leadId}`, `/master/${listingId}`, `/radar/${listingId}`]) revalidatePath(p);
  return { ok: true, data: undefined };
}
