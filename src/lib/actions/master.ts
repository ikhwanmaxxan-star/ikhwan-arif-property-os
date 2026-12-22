"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { AD_PERMISSIONS, AVAILABILITIES, COA_STATUSES } from "@/lib/constants";
import { requireUser } from "@/lib/supabase/server";
import type { Result } from "@/lib/types";
import { masterSchema, uuid } from "@/lib/validation";
import { cleaningPhotos, dbFail, fail, invalid } from "./helpers";

const done = (): Result => { revalidatePath("/", "layout"); return { ok: true, data: undefined }; };
const missing = () => fail("This listing no longer exists, or it is one of your own. Edit your own listings under My Listings.");

// Every write below is limited to co-agent rows: the owner's own listings are mirrored
// from My Listings and would be overwritten there.
export async function saveListing(id: string | null, input: Record<string, unknown>): Promise<Result<{ id: string; code: string }>> {
  if (id !== null && !uuid.safeParse(id).success) return missing();
  const p = masterSchema.safeParse(input);
  if (!p.success) return invalid(p.error);
  const { supabase } = await requireUser();
  const q = id
    ? supabase.from("master_listings").update(p.data).eq("id", id).is("property_id", null)
    : supabase.from("master_listings").insert(p.data);
  const { data, error } = await q.select("id, code").maybeSingle();
  if (error) return dbFail("saveListing", error);
  if (!data) return missing();
  revalidatePath("/", "layout");
  return { ok: true, data };
}

const quick = z.discriminatedUnion("field", [
  z.object({ field: z.literal("availability"), value: z.enum(AVAILABILITIES) }),
  z.object({ field: z.literal("coa_status"), value: z.enum(COA_STATUSES) }),
  z.object({ field: z.literal("ad_permission"), value: z.enum(AD_PERMISSIONS) }),
  z.object({ field: z.literal("photo_permission"), value: z.enum(AD_PERMISSIONS) }),
  z.object({ field: z.literal("review_note"), value: z.null() }),
  z.object({ field: z.literal("archived"), value: z.boolean() }),
]);
export async function updateListing(id: string, field: string, value: unknown): Promise<Result> {
  const p = quick.safeParse({ field, value });
  if (!uuid.safeParse(id).success || !p.success) return fail("That value is not allowed.");
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("master_listings").update({ [p.data.field]: p.data.value } as never)
    .eq("id", id).is("property_id", null).select("id");
  if (error) return dbFail("updateListing", error);
  return data.length ? done() : missing();
}

export async function setListingFavourite(id: string, propertyId: string | null, value: boolean): Promise<Result> {
  if (!uuid.safeParse(id).success || (propertyId !== null && !uuid.safeParse(propertyId).success)) return missing();
  const { supabase } = await requireUser();
  const { error } = propertyId
    ? await supabase.from("properties").update({ is_favourite: Boolean(value) }).eq("id", propertyId).select("id").single()
    : await supabase.from("master_listings").update({ is_favourite: Boolean(value) }).eq("id", id).select("id").single();
  return error ? dbFail("setListingFavourite", error) : done();
}

export async function deleteListing(id: string): Promise<Result> {
  if (!uuid.safeParse(id).success) return missing();
  const { supabase } = await requireUser();
  const { data, error } = await cleaningPhotos(supabase, "id", id, () => supabase.from("master_listings").delete().eq("id", id).is("property_id", null).select("id"));
  if (error) return dbFail("deleteListing", error);
  return data.length ? done() : missing();
}

export async function addListingNote(listingId: string, body: string): Promise<Result> {
  const b = z.string().trim().min(1, "Write a note first").max(4000).safeParse(body);
  if (!uuid.safeParse(listingId).success) return missing();
  if (!b.success) return fail(b.error.issues[0].message);
  const { supabase } = await requireUser();
  const { error } = await supabase.from("master_notes").insert({ listing_id: listingId, body: b.data });
  return error ? dbFail("addListingNote", error) : done();
}

export async function deleteListingNote(id: string): Promise<Result> {
  if (!uuid.safeParse(id).success) return fail("Note not found.");
  const { supabase } = await requireUser();
  const { error } = await supabase.from("master_notes").delete().eq("id", id);
  return error ? dbFail("deleteListingNote", error) : done();
}

/** Recent searches are a convenience, so a failure here never interrupts the search. */
export async function rememberSearch(q: string): Promise<void> {
  const query = new URLSearchParams({ q: String(q).trim().slice(0, 200) }).toString();
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc("remember_search", { p_query: query });
  if (error) console.error("[rememberSearch]", error.message);
}

export async function saveSearch(name: string, query: string): Promise<Result> {
  const p = z.object({ name: z.string().trim().min(1, "Give the search a name").max(80), query: z.string().min(1).max(2000) }).safeParse({ name, query });
  if (!p.success) return fail(p.error.issues[0].message);
  const { supabase } = await requireUser();
  const { error } = await supabase.from("saved_searches").insert(p.data);
  if (error?.code === "23505") return fail("You already have a saved search with that name.");
  return error ? dbFail("saveSearch", error) : done();
}

export async function deleteSearch(id: string): Promise<Result> {
  if (!uuid.safeParse(id).success) return fail("Search not found.");
  const { supabase } = await requireUser();
  const { error } = await supabase.from("saved_searches").delete().eq("id", id);
  return error ? dbFail("deleteSearch", error) : done();
}

const aliasSchema = z.object({
  alias: z.string().trim().toLowerCase().min(2, "Use at least 2 characters").max(60),
  meaning: z.string().trim().min(2, "Use at least 2 characters").max(120),
});
export async function addAlias(input: Record<string, unknown>): Promise<Result> {
  const p = aliasSchema.safeParse(input);
  if (!p.success) return invalid(p.error);
  const { supabase } = await requireUser();
  const { error } = await supabase.from("search_aliases").insert(p.data);
  if (error?.code === "23505") return fail("That short form is already in your list.");
  return error ? dbFail("addAlias", error) : done();
}

export async function deleteAlias(id: string): Promise<Result> {
  if (!uuid.safeParse(id).success) return fail("Short form not found.");
  const { supabase } = await requireUser();
  const { error } = await supabase.from("search_aliases").delete().eq("id", id);
  return error ? dbFail("deleteAlias", error) : done();
}
