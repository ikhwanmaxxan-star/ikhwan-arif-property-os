import "server-only";
import { parseSearch } from "./listing-text";
import { PAGE_SIZE, pageOf, param, signThumbs, type Params } from "./queries";
import { withNames } from "./short-name";
import { requireUser } from "./supabase/server";
import type { MasterHit, SavedSearch } from "./types";

// Filters that accept several values, written in the address as a|b|c
const MULTI = ["category", "state", "area", "district", "project", "tenure", "title_type", "bumi_status", "furnishing", "renovation",
  "lot_position", "coa_status", "ad_permission", "availability", "source"] as const;
const COLUMN: Record<string, string> = { project: "project_name", source: "source_channel" };
const RANGES: Record<string, string> = {
  min: "price_min", max: "price_max", bu_min: "built_up_sqft_min", bu_max: "built_up_sqft_max", land_min: "land_sqft_min", land_max: "land_sqft_max",
  bmv: "bmv_min", beds: "bedrooms_min", baths: "bathrooms_min",
};
export const MASTER_TABS = [
  ["", "All"], ["new", "New this week"], ["sale", "For sale"], ["rent", "For rent"], ["own", "My own"], ["agent", "Co-agent"],
  ["fav", "Favourites"], ["ready", "Ready to advertise"], ["advertised", "Advertised"], ["drops", "Price drops"], ["review", "To check"], ["due", "To verify"], ["waiting", "Waiting for reply"], ["archived", "Archived"],
] as const;

/** Combines the search bar, the filters and the open tab. A filter chosen by hand wins over the search text. */
export async function searchMaster(p: Params) {
  const { supabase } = await requireUser();
  const page = pageOf(p);
  const { data: aliases } = await supabase.from("search_aliases").select("alias, meaning");
  const intent = parseSearch(param(p, "q"), aliases ?? []);
  const f: Record<string, unknown> = { ...intent.filters, terms: intent.terms, places: intent.places, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE };

  for (const k of MULTI) if (param(p, k)) f[COLUMN[k] ?? k] = param(p, k).split("|").filter(Boolean).slice(0, 50);
  for (const [k, target] of Object.entries(RANGES)) {
    const n = Number(param(p, k).replace(/,/g, ""));
    if (param(p, k) && Number.isFinite(n) && n >= 0) {
      f[target] = n;
      if (target === "bedrooms_min") delete f.bedrooms_max;
    }
  }
  const tab = param(p, "tab");
  const txn = tab === "sale" ? "For Sale" : tab === "rent" ? "For Rent" : param(p, "txn");
  if (txn === "For Sale" || txn === "For Rent") f.txn = txn;
  const days = Number(param(p, "days"));
  if (Number.isInteger(days) && days > 0 && days <= 3650) f.days = days;
  if (tab === "new") f.days = Math.min(Number(f.days ?? 7), 7);
  if (tab === "own") f.kind = ["Own"];
  if (tab === "agent") f.kind = ["Co-Agent"];
  if (tab === "fav") f.favourite = true;
  if (tab === "drops" || param(p, "dropped")) f.dropped = true;
  if (tab === "ready") f.ready = true;
  if (tab === "advertised") f.advertised = true;
  if (tab === "due") f.due = true;
  if (tab === "waiting") f.waiting = true;
  if (/^\d{6,15}$/.test(param(p, "agent"))) f.agent = param(p, "agent");
  if (tab === "review") f.review = true;
  if (/^[0-9a-f-]{36}$/.test(param(p, "import"))) f.import_id = param(p, "import");
  if (tab === "archived") f.archived = true;
  if (param(p, "owner_direct")) f.owner_direct = true;
  if (param(p, "sort")) f.sort = param(p, "sort");

  const { data, error } = await supabase.rpc("search_master", { p: f as never });
  if (error) throw new Error(`Search failed: ${error.message}`);
  const r = data as unknown as { total: number; fuzzy: boolean; rows: MasterHit[] };
  return { rows: await signThumbs(await withNames(supabase, r.rows)), count: r.total, fuzzy: r.fuzzy, page, understood: intent.understood };
}

export async function getSearches() {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("saved_searches").select("id, name, query").order("used_at", { ascending: false }).limit(60);
  if (error) throw new Error(`Could not load searches: ${error.message}`);
  const all = data as SavedSearch[];
  return { saved: all.filter((s) => s.name), recent: all.filter((s) => !s.name).slice(0, 6) };
}
