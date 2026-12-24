// What agents see through the owner's link, and how they narrow it down. Pure, so it can be tested.
import { parseSearch } from "./listing-text.ts";

export type BoardRow = {
  code: string; title: string; category: string | null; transaction_type: string; area: string | null; city: string | null; state: string | null; asking_price: number | null; rental_price: number | null;
  bedrooms: number | null; bathrooms: number | null; built_up_sqft: number | null; land_sqft: number | null; tenure: string | null; offer: string | null; availability: string; source_url: string | null; posted_on: string | null;
};
export type Board = { name: string; phone: string | null; agency: string | null; ren: string | null; updated: string | null; rows: BoardRow[] };

export const TYPES: [string, string, RegExp][] = [
  ["landed", "Landed", /terrace|townhouse|semi-detached|bungalow/i], ["condo", "Condo", /condominium|serviced residence|studio/i], ["apartment", "Apartment", /^apartment$/i], ["flat", "Flat", /^flat$/i],
  ["commercial", "Shop, office, factory", /shoplot|office|commercial property|factory|warehouse|industrial property/i], ["land", "Land", / land$|^land$/i],
];
export const typeOf = (r: BoardRow) => TYPES.find(([, , re]) => re.test(r.category ?? ""))?.[0] ?? "other";
/** In RM thousand; the top is included in the next band. */
export const PRICES: [string, string][] = [["0-200", "Below 200k"], ["200-300", "200k to 300k"], ["300-500", "300k to 500k"], ["500-800", "500k to 800k"], ["800-1500", "800k to 1.5M"], ["1500-", "Above 1.5M"]];
export const RENTS: [string, string][] = [["0-1", "Below 1,000"], ["1-2", "1,000 to 2,000"], ["2-3", "2,000 to 3,000"], ["3-", "Above 3,000"]];
export const STATUS: [string, string, string[]][] = [["", "Available", ["Available"]], ["booked", "Booked", ["Reserved"]], ["ask", "Ask first", ["Unverified", "Recheck Required"]], ["all", "All", []]];
export const statusOf = (r: BoardRow) => STATUS.find(([, , s]) => s.includes(r.availability))?.[1] ?? "Ask first";
const inStatus = (r: BoardRow, k: string) => { const s = STATUS.find(([x]) => x === k) ?? STATUS[0]; return !s[2].length || s[2].includes(r.availability); };

export type Pick = { q?: string; type?: string; price?: string; area?: string; status?: string; deal?: string };
const plain = (s: string) => ` ${s.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;

export function narrow(rows: BoardRow[], p: Pick) {
  const rent = p.deal === "rent", { filters: f, terms } = parseSearch((p.q ?? "").slice(0, 200));
  const cost = (r: BoardRow) => (rent ? r.rental_price : r.asking_price);
  const [lo, hi] = /^\d+-\d*$/.test(p.price ?? "") ? p.price!.split("-").map((x) => (x ? Number(x) * 1000 : Infinity)) : [0, Infinity];
  const under = (n: number | null, min?: number, max?: number) => (min === undefined && max === undefined) || (n !== null && n >= (min ?? 0) && n <= (max ?? Infinity));
  // Everything except type and status, so their counts say what choosing them would show
  const near = rows.filter((r) => {
    const c = cost(r), text = plain([r.title, r.area, r.city, r.state, r.category, r.code].filter(Boolean).join(" "));
    return (rent ? r.transaction_type !== "For Sale" : r.transaction_type !== "For Rent") && (!p.price || (c !== null && c >= lo && c < hi)) && (!p.area || (r.area ?? r.city) === p.area)
      && under(c, f.price_min, f.price_max) && under(r.bedrooms, f.bedrooms_min, f.bedrooms_max) && under(r.bathrooms, f.bathrooms_min) && under(r.built_up_sqft, f.built_up_sqft_min ?? f.size_min, f.built_up_sqft_max ?? f.size_max)
      && under(r.land_sqft, f.land_sqft_min, f.land_sqft_max) && (!f.category || f.category.includes(r.category ?? "")) && (!f.tenure || f.tenure.includes(r.tenure ?? ""))
      && terms.every((t) => t.some((w) => text.includes(plain(w)) || (w.length > 4 && text.replaceAll(" ", "").includes(w.replaceAll(" ", "")))));
  });
  const status = p.status ?? "", byStatus = near.filter((r) => inStatus(r, status)), byType = near.filter((r) => !p.type || typeOf(r) === p.type);
  return {
    rows: byStatus.filter((r) => !p.type || typeOf(r) === p.type),
    types: Object.fromEntries([...TYPES.map(([k]) => k), "other"].map((k) => [k, byStatus.filter((r) => typeOf(r) === k).length])) as Record<string, number>, anyType: byStatus.length,
    statuses: Object.fromEntries(STATUS.map(([k]) => [k, byType.filter((r) => inStatus(r, k)).length])) as Record<string, number>,
  };
}
