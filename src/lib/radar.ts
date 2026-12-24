import type { Database } from "./database.types";

export type Valuation = Database["public"]["Tables"]["valuations"]["Row"];
export type RadarRow = {
  id: string; code: string; property_id: string | null; title: string; project_name: string | null; area: string | null; city: string | null; state: string; category: string | null; storeys: number | null; asking_price: number; built_up_sqft: number | null; land_sqft: number | null;
  tenure: string | null; offer: string | null; availability: string; listed_on: string; source_channel: string | null; sale: Valuation | null; ask: Valuation | null;
};
export type RadarPage = { records: { transactions: number; asking: number }; counts: { checked: number; valued: number; shortlist: number; asking: number; deeper: number; none: number; no_type: number; no_size: number }; rows: RadarRow[] };
export const SOURCE_LABEL = { Transaction: "NAPIC completed sales", Asking: "Portal asking prices" } as const;

/** Sites anyone can look at for free. They are opened for the person, never read by the app. */
export const FREE_SITES = [
  { name: "Brickz", host: "brickz.my", kind: "sold" }, { name: "List.my", host: "list.my", kind: "sold" }, { name: "NewProjek", host: "newprojek.com", kind: "sold" }, { name: "EdgeProp", host: "edgeprop.my", kind: "asking" },
  { name: "PropertyGuru", host: "propertyguru.com.my", kind: "asking" }, { name: "iProperty", host: "iproperty.com.my", kind: "asking" }, { name: "Mudah", host: "mudah.my", kind: "asking" },
];

export const gapText = (d: number | null) => (d == null ? "" : d > 0 ? `${d.toFixed(0)}% below` : d < 0 ? `${(-d).toFixed(0)}% above` : "same as");
export function missing(v: Valuation | null) {
  if (!v) return "Not compared yet.";
  if (v.reason === "Type") return "The property type is missing or too general. Edit the listing and choose an exact type.";
  if (v.reason === "Size") return "The size is not known, and fewer than 3 prices are from the same project. Add the size to the listing.";
  return v.n ? `Only ${v.n} similar ${v.n === 1 ? "price" : "prices"} found. At least 3 are needed.` : "No similar prices found in your data.";
}
/** Why the estimate has the confidence it has. */
export function because(v: Valuation) {
  return [`${v.n} similar ${v.n === 1 ? "price" : "prices"}`, v.scope === "Project" ? "in the same project" : "in the same area, not the same project", v.basis === "None" ? "size not compared, because the listing does not state it" : `compared by ${v.basis === "Land" ? "land size" : "built-up size"}`,
    v.spread != null && (v.spread <= 0.2 ? "prices are close together" : v.spread <= 0.35 ? "prices vary" : "prices vary a lot")].filter(Boolean).join(", ");
}
