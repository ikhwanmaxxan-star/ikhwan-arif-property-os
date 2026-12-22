"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/supabase/server";
import type { Result } from "@/lib/types";
import { uuid } from "@/lib/validation";
import { dbFail, fail } from "./helpers";

const done = (): Result => { revalidatePath("/", "layout"); return { ok: true, data: undefined }; };
const ids = z.array(uuid).min(1).max(50);

/** Records whether listings are the same property. Every listing, its agent and its source stay as they are. */
export async function decideMatch(listing: string, others: string[], same: boolean): Promise<Result> {
  if (!uuid.safeParse(listing).success || !ids.safeParse(others).success) return fail("Listing not found.");
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc("decide_match", { p_listing: listing, p_others: others, p_same: Boolean(same) });
  if (error?.code === "P0002") return fail("One of these listings no longer exists. Refresh the page.");
  return error ? dbFail("decideMatch", error) : done();
}

export async function matchByCode(listing: string, input: Record<string, unknown>): Promise<Result> {
  const code = z.string().trim().toUpperCase().regex(/^ML-\d{1,12}$/, "Write a code such as ML-00012").safeParse(input.code);
  if (!code.success) return fail(code.error.issues[0].message, { code: code.error.issues[0].message });
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("master_listings").select("id").eq("code", code.data).maybeSingle();
  if (error) return dbFail("matchByCode", error);
  if (!data) return fail(`${code.data} was not found.`, { code: "Not found" });
  if (data.id === listing) return fail("That is this listing.", { code: "That is this listing" });
  return decideMatch(listing, [data.id], true);
}

/** Notes that the agent was messaged, so the listing shows as waiting for a reply. */
export async function markAsked(listings: string[]): Promise<Result> {
  if (!ids.safeParse(listings).success) return fail("Listing not found.");
  const { supabase } = await requireUser();
  const { error } = await supabase.from("master_listings").update({ asked_at: new Date().toISOString() }).in("id", listings).is("property_id", null);
  return error ? dbFail("markAsked", error) : done();
}

/** The agent says the unit is still there: the check date is renewed even if the status was already Available. */
export async function confirmAvailable(id: string): Promise<Result> {
  if (!uuid.safeParse(id).success) return fail("Listing not found.");
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("master_listings").update({ availability: "Available", verified_at: new Date().toISOString() }).eq("id", id).is("property_id", null).select("id");
  if (error) return dbFail("confirmAvailable", error);
  return data.length ? done() : fail("This listing no longer exists.");
}

export async function saveAgentNote(key: string, input: Record<string, unknown>): Promise<Result> {
  const p = z.object({ key: z.string().regex(/^\d{6,15}$/), note: z.string().trim().max(2000) }).safeParse({ key, note: input.note });
  if (!p.success) return fail("This note is too long.");
  const { supabase } = await requireUser();
  const { error } = p.data.note
    ? await supabase.from("agents").upsert({ phone_key: p.data.key, note: p.data.note, updated_at: new Date().toISOString() }, { onConflict: "user_id,phone_key" })
    : await supabase.from("agents").delete().eq("phone_key", p.data.key);
  return error ? dbFail("saveAgentNote", error) : done();
}
