import "server-only";
import { IMAGE_BUCKET } from "./constants";
import { normalizePhone } from "./format";
import { requireUser } from "./supabase/server";
import type { ImageRow, Lead, Property, SignedImage, Task } from "./types";

export const PAGE_SIZE = 24;
export type Params = Record<string, string | string[] | undefined>;
export const param = (p: Params, k: string) => {
  const v = p[k];
  return (Array.isArray(v) ? v[0] : v)?.trim() || "";
};
const amount = (p: Params, k: string) => {
  const n = Number(param(p, k).replace(/,/g, ""));
  return param(p, k) && Number.isFinite(n) && n >= 0 ? n : null;
};
export const pageOf = (p: Params) => Math.min(10_000, Math.max(1, Math.floor(Number(param(p, "page"))) || 1));

/** Case-insensitive "contains", with the user's % _ \ treated literally. */
export const likePattern = (q: string) => `%${q.toLowerCase().replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

/** Lead search: a phone number matches however it was typed or saved. */
export function leadPattern(q: string) {
  const isPhone = /^[+\d\s()-]+$/.test(q) && q.replace(/\D/g, "").length >= 6;
  return likePattern(isPhone ? normalizePhone(q) : q);
}

const thumbPath = (p: string) => p.replace(/\.jpg$/, ".thumb.jpg");

/** Short-lived links to private photos, keyed by storage path. */
async function signPaths(paths: string[]) {
  const map = new Map<string, string>();
  if (!paths.length) return map;
  const { supabase } = await requireUser();
  const { data, error } = await supabase.storage.from(IMAGE_BUCKET).createSignedUrls(paths, 3600);
  if (error) console.error("[signPaths]", error.message);
  data?.forEach((d) => d.path && d.signedUrl && map.set(d.path, d.signedUrl));
  return map;
}
export async function signThumbs<T extends { main_image_path: string | null }>(rows: T[]) {
  const urls = await signPaths(rows.flatMap((r) => (r.main_image_path ? [thumbPath(r.main_image_path)] : [])));
  return rows.map((r) => ({ ...r, thumb: r.main_image_path ? (urls.get(thumbPath(r.main_image_path)) ?? null) : null }));
}
export async function signImages(rows: Pick<ImageRow, "id" | "is_main" | "storage_path">[]): Promise<SignedImage[]> {
  const urls = await signPaths(rows.flatMap((r) => [r.storage_path, thumbPath(r.storage_path)]));
  return rows.map((r) => ({
    id: r.id, is_main: r.is_main, storage_path: r.storage_path,
    url: urls.get(r.storage_path) ?? "",
    thumb: urls.get(thumbPath(r.storage_path)) ?? urls.get(r.storage_path) ?? "",
  }));
}

const PROPERTY_SORTS: Record<string, [string, boolean]> = {
  latest: ["created_at", false], oldest: ["created_at", true],
  price_asc: ["price", true], price_desc: ["price", false],
  title_asc: ["title", true], title_desc: ["title", false],
  area_asc: ["area", true], area_desc: ["area", false],
  size_asc: ["built_up_sqft", true], size_desc: ["built_up_sqft", false],
  status_asc: ["effective_status", true], status_desc: ["effective_status", false],
};

export async function listProperties(p: Params) {
  const { supabase } = await requireUser();
  const page = pageOf(p);
  const txn = param(p, "txn");
  // Rental searches compare rent; everything else compares the listing's main price.
  const priceCol = txn === "For Rent" ? "rental_price" : "list_price";
  let q = supabase.from("properties_view").select("*", { count: "exact" });

  const term = param(p, "q");
  if (term) q = q.ilike("search_text", likePattern(term.slice(0, 100)));
  if (param(p, "state")) q = q.eq("state", param(p, "state"));
  if (param(p, "area")) q = q.eq("area", param(p, "area"));
  if (param(p, "type")) q = q.eq("property_type", param(p, "type"));
  if (param(p, "category")) q = q.eq("category", param(p, "category"));
  if (param(p, "status")) q = q.eq("effective_status", param(p, "status"));
  if (param(p, "listing")) q = q.eq("effective_listing_status", param(p, "listing"));
  if (param(p, "fav")) q = q.eq("is_favourite", true);
  // Dual listings show up under both "For Sale" and "For Rent".
  if (txn === "For Sale" || txn === "For Rent") q = q.in("transaction_type", [txn, "For Sale / Rent"]);
  else if (txn) q = q.eq("transaction_type", txn);
  const min = amount(p, "min");
  const max = amount(p, "max");
  if (min !== null) q = q.gte(priceCol, min);
  if (max !== null) q = q.lte(priceCol, max);

  const [col, ascending] = PROPERTY_SORTS[param(p, "sort")] ?? PROPERTY_SORTS.latest;
  const { data, count, error } = await q
    .order((col === "price" ? priceCol : col) as "created_at", { ascending, nullsFirst: false })
    .order("id")
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (error && error.code !== "PGRST103") throw new Error(`Could not load properties: ${error.message}`);
  return { rows: await signThumbs((data ?? []) as unknown as Property[]), count: count ?? 0, page };
}

export async function listLeads(p: Params, size = PAGE_SIZE) {
  const { supabase } = await requireUser();
  const page = pageOf(p);
  let q = supabase.from("leads_view").select("*", { count: "exact" });
  const term = param(p, "q");
  if (term) q = q.ilike("search_text", leadPattern(term.slice(0, 100)));
  for (const k of ["category", "status", "source", "classification"] as const)
    if (param(p, k)) q = q.eq(k, param(p, k));
  const stage = param(p, "stage");
  if (stage === "open") q = q.not("status", "in", "(Converted,Lost)");
  if (stage === "follow-up") q = q.eq("needs_follow_up", true);

  const sort = param(p, "sort");
  if (sort === "oldest") q = q.order("created_at", { ascending: true });
  else if (sort === "name") q = q.order("full_name");
  else if (sort === "follow-up") q = q.order("next_follow_up_at", { nullsFirst: false });
  else q = q.order("created_at", { ascending: false });
  const { data, count, error } = await q.order("id").range((page - 1) * size, page * size - 1);
  if (error && error.code !== "PGRST103") throw new Error(`Could not load leads: ${error.message}`);
  return { rows: (data ?? []) as unknown as Lead[], count: count ?? 0, page };
}

export const asTasks = (d: unknown) => (d ?? []) as Task[];
