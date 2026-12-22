"use server";

import { revalidatePath } from "next/cache";
import { IMAGE_BUCKET, MAX_IMAGES, PROPERTY_STATUSES } from "@/lib/constants";
import { requireUser } from "@/lib/supabase/server";
import type { Result } from "@/lib/types";
import { propertySchema, uuid } from "@/lib/validation";
import { dbFail, fail, invalid } from "./helpers";

type Input = Record<string, unknown>;
export type Duplicate = { id: string; code: string; title: string; area: string; effective_status: string; reason: string };
const thumbOf = (path: string) => path.replace(/\.jpg$/, ".thumb.jpg");

/** Creates or updates a listing. Likely duplicates come back first unless `force` is set. */
export async function saveProperty(
  id: string | null, input: Input, force = false,
): Promise<Result<{ id: string; code: string; duplicates?: undefined } | { duplicates: Duplicate[] }>> {
  if (id !== null && !uuid.safeParse(id).success) return fail("Property not found.");
  const p = propertySchema.safeParse(input);
  if (!p.success) return invalid(p.error);
  const { supabase } = await requireUser();
  const v = p.data;

  if (!force) {
    const { data, error } = await supabase.rpc("find_duplicate_properties", {
      p_title: v.title, p_category: v.category, p_area: v.area,
      p_address: v.full_address ?? undefined, p_project: v.project_name ?? undefined,
      p_built_up: v.built_up_sqft ?? undefined, p_floor: v.floor_level ?? undefined,
      p_owner_phone: v.owner_phone ?? undefined, p_exclude: id ?? undefined,
    });
    if (error) return dbFail("findDuplicates", error);
    if (data.length) return { ok: true, data: { duplicates: data as Duplicate[] } };
  }

  const q = id
    ? supabase.from("properties").update(v).eq("id", id)
    : supabase.from("properties").insert(v);
  const { data, error } = await q.select("id, code").single();
  if (error) return dbFail("saveProperty", error);
  revalidatePath("/", "layout");
  return { ok: true, data };
}

export async function deleteProperty(id: string): Promise<Result> {
  if (!uuid.safeParse(id).success) return fail("Property not found.");
  const { supabase } = await requireUser();
  const { data: images } = await supabase.from("property_images").select("storage_path").eq("property_id", id);
  const { data, error } = await supabase.from("properties").delete().eq("id", id).select("id");
  if (error) return dbFail("deleteProperty", error);
  if (!data.length) return fail("This property no longer exists.");
  if (images?.length) {
    const { error: e } = await supabase.storage.from(IMAGE_BUCKET)
      .remove(images.flatMap((i) => [i.storage_path, thumbOf(i.storage_path)]));
    if (e) console.error("[deleteProperty] photo cleanup", e.message);
  }
  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}

export async function setFavourite(id: string, value: boolean): Promise<Result> {
  if (!uuid.safeParse(id).success) return fail("Property not found.");
  const { supabase } = await requireUser();
  const { error } = await supabase.from("properties").update({ is_favourite: Boolean(value) }).eq("id", id).select("id").single();
  if (error) return dbFail("setFavourite", error);
  revalidatePath("/properties", "layout");
  return { ok: true, data: undefined };
}

export async function setPropertyStatus(id: string, status: string): Promise<Result> {
  if (!uuid.safeParse(id).success || !(PROPERTY_STATUSES as readonly string[]).includes(status)) return fail("Invalid status.");
  const { supabase } = await requireUser();
  const { error } = await supabase.from("properties").update({ property_status: status }).eq("id", id).select("id").single();
  if (error) return dbFail("setPropertyStatus", error);
  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}

/** Registers a photo the browser has already uploaded to the owner's private folder. */
export async function addImage(propertyId: string, path: string): Promise<Result> {
  const { supabase, user } = await requireUser();
  if (!uuid.safeParse(propertyId).success || !new RegExp(`^${user.id}/${propertyId}/[0-9a-f-]{36}\\.jpg$`).test(path))
    return fail("Invalid photo.");
  const { data: existing, error: e } = await supabase
    .from("property_images").select("is_main, sort_order").eq("property_id", propertyId);
  if (e) return dbFail("addImage", e);
  if (existing.length >= MAX_IMAGES) return fail(`A listing can hold up to ${MAX_IMAGES} photos.`);
  const { error } = await supabase.from("property_images").insert({
    property_id: propertyId,
    storage_path: path,
    is_main: !existing.some((i) => i.is_main),
    sort_order: Math.max(-1, ...existing.map((i) => i.sort_order)) + 1,
  });
  if (error) return dbFail("addImage", error);
  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}

export async function setMainImage(id: string): Promise<Result> {
  if (!uuid.safeParse(id).success) return fail("Photo not found.");
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc("set_main_image", { p_image: id });
  if (error) return dbFail("setMainImage", error);
  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}

export async function deleteImage(id: string): Promise<Result> {
  if (!uuid.safeParse(id).success) return fail("Photo not found.");
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("property_images").delete().eq("id", id)
    .select("property_id, storage_path, is_main").single();
  if (error) return dbFail("deleteImage", error);
  const { error: e } = await supabase.storage.from(IMAGE_BUCKET).remove([data.storage_path, thumbOf(data.storage_path)]);
  if (e) console.error("[deleteImage] file cleanup", e.message);
  if (data.is_main) {
    const { data: next } = await supabase.from("property_images").select("id")
      .eq("property_id", data.property_id).order("sort_order").limit(1).maybeSingle();
    if (next) await supabase.rpc("set_main_image", { p_image: next.id });
  }
  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}
