"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { unknownPlaceholders } from "@/lib/ads";
import { AD_PLATFORMS, AD_STATUSES, IMAGE_BUCKET, MAX_IMAGES } from "@/lib/constants";
import { requireUser } from "@/lib/supabase/server";
import type { Result } from "@/lib/types";
import { uuid } from "@/lib/validation";
import { dbFail, fail, invalid } from "./helpers";

const done = (): Result => { revalidatePath("/", "layout"); return { ok: true, data: undefined }; };
const blank = (v: unknown) => (v === "" || v === undefined ? null : v);
const day = z.preprocess(blank, z.iso.date("Enter a date").nullable());
const recordSchema = z.object({
  listing_id: uuid, platform: z.enum(AD_PLATFORMS), status: z.enum(AD_STATUSES), published_on: day, expires_on: day,
  url: z.preprocess((v) => blank(typeof v === "string" ? v.trim() : v), z.url({ protocol: /^https?$/, error: "Enter a full link, starting with https://" }).max(1000).nullable()),
}).refine((v) => !v.expires_on || !v.published_on || v.expires_on >= v.published_on, { path: ["expires_on"], message: "This is before the publish date" });

/** Records where an ad stands. Nothing is ever posted from here. */
export async function saveAd(input: Record<string, unknown>): Promise<Result> {
  const p = recordSchema.safeParse(input);
  if (!p.success) return invalid(p.error);
  const { supabase } = await requireUser();
  const { listing_id, platform, status, ...rest } = p.data;
  const ads = () => supabase.from("advertising_records");
  let error;
  if (status === "Not Advertised") ({ error } = await ads().delete().eq("listing_id", listing_id).eq("platform", platform));
  else {
    // Not an upsert: the readiness rule differs between a new ad and a correction to one already posted
    const changed = await ads().update({ status, ...rest }).eq("listing_id", listing_id).eq("platform", platform).select("id");
    error = changed.error ?? (changed.data.length ? null : (await ads().insert({ listing_id, platform, status, ...rest })).error);
  }
  if (error?.message.includes("NOT_READY")) return fail("This listing is not ready to advertise. Check availability and permissions first.");
  return error ? dbFail("saveAd", error) : done();
}

/** The owner has changed the price in the ad itself: compare against today's price from now on. */
export async function adPriceUpdated(id: string): Promise<Result> {
  if (!uuid.safeParse(id).success) return fail("Ad not found.");
  const { supabase } = await requireUser();
  const { error } = await supabase.from("advertising_records").update({ ad_price: null }).eq("id", id).eq("status", "Published").select("id").single();
  return error ? dbFail("adPriceUpdated", error) : done();
}

/** An empty template goes back to the built-in one. */
export async function saveTemplate(platform: string, input: Record<string, unknown>): Promise<Result> {
  const p = z.object({ platform: z.enum(AD_PLATFORMS), body: z.string().trim().max(4000, "Use at most 4,000 characters").transform((v) => v.replace(/\r\n/g, "\n")) }).safeParse({ platform, body: input.body });
  if (!p.success) return invalid(p.error);
  const { supabase } = await requireUser();
  if (!p.data.body) {
    const { error } = await supabase.from("ad_templates").delete().eq("platform", p.data.platform);
    return error ? dbFail("saveTemplate", error) : done();
  }
  const bad = unknownPlaceholders(p.data.body);
  if (bad.length) return fail(`Unknown field: {${bad[0]}}`, { body: `{${bad[0]}} is not in the list of fields` });
  if (p.data.body.length < 10) return fail("This template is too short.", { body: "Too short" });
  const { error } = await supabase.from("ad_templates").upsert({ ...p.data, updated_at: new Date().toISOString() }, { onConflict: "user_id,platform" });
  return error ? dbFail("saveTemplate", error) : done();
}

/** Registers a photo the browser has already uploaded to the owner's private folder. `first`: only when there is none yet, and the pages are refreshed later. */
export async function addListingPhoto(listingId: string, path: string, first = false): Promise<Result> {
  const { supabase, user } = await requireUser();
  if (!uuid.safeParse(listingId).success || !new RegExp(`^${user.id}/${listingId}/[0-9a-f-]{36}\\.jpg$`).test(path)) return fail("Invalid photo.");
  const [{ count, error: e }, listing] = await Promise.all([
    supabase.from("master_photos").select("id", { count: "exact", head: true }).eq("listing_id", listingId),
    supabase.from("master_listings").select("id").eq("id", listingId).is("property_id", null).maybeSingle(),
  ]);
  if (e || listing.error) return dbFail("addListingPhoto", (e ?? listing.error)!);
  if (!listing.data) return fail("This listing no longer exists.");
  if ((count ?? 0) >= MAX_IMAGES) return fail(`A listing can hold up to ${MAX_IMAGES} photos.`);
  if (first && count) return fail("This listing already has a photo.");
  const { error } = await supabase.from("master_photos").insert({ listing_id: listingId, storage_path: path });
  return error ? dbFail("addListingPhoto", error) : first ? { ok: true, data: undefined } : done();
}

export async function deleteListingPhoto(id: string): Promise<Result> {
  if (!uuid.safeParse(id).success) return fail("Photo not found.");
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("master_photos").delete().eq("id", id).select("storage_path").single();
  if (error) return dbFail("deleteListingPhoto", error);
  const { error: e } = await supabase.storage.from(IMAGE_BUCKET).remove([data.storage_path, data.storage_path.replace(/\.jpg$/, ".thumb.jpg")]);
  if (e) console.error("[deleteListingPhoto] file cleanup", e.message);
  return done();
}
