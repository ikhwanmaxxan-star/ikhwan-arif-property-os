// Narrows Telegram results that are already on the screen. Nothing is searched again.
import type { Hit } from "./telegram-live.ts";

export type Picked = { deal: "" | "sale" | "rent"; kind: "" | Hit["kind"]; type: string };
export const ALL: Picked = { deal: "", kind: "", type: "" };

export const DEALS = [["", "All"], ["sale", "For sale"], ["rent", "For rent"]] as const;
export const KINDS = [["Subsale", "Subsale"], ["Auction", "Auction"], ["New Project", "New project"]] as const;
const TYPES: [string, string, RegExp][] = [
  ["landed", "Landed", /terrace|townhouse|semi-detached|bungalow/i],
  ["apartment", "Apartment / flat", /^(?:apartment|flat)$/i],
  ["condo", "Condo", /condominium|serviced residence|studio/i],
  ["land", "Land", /land$/i],
  ["business", "Shop / factory", /./],
];
export const TYPE_CHOICES: [string, string][] = [...TYPES.map(([v, l]): [string, string] => [v, l]), ["unknown", "Type not stated"]];
export const typeOf = (h: Hit) => (h.category ? TYPES.find(([, , re]) => re.test(h.category))![0] : "unknown");

/** One listing under the chosen filters, or null. A home offered both ways shows its rent under "For rent". */
function under(h: Hit, { deal, kind, type }: Picked): Hit | null {
  if (type && typeOf(h) !== type) return null;
  if (deal === "rent") {
    if (h.rent) return h;
    return h.alsoRent === undefined ? null : { ...h, rent: true, price: h.alsoRent, missing: [...h.missing.filter((m) => m !== "Price not stated"), ...(h.alsoRent === null ? ["Rent not stated"] : [])] };
  }
  // Subsale and auction are ways to sell, so they leave rentals out
  if ((deal === "sale" || kind) && h.rent) return null;
  return kind && h.kind !== kind ? null : h;
}
export const narrow = (hits: Hit[], p: Picked) => hits.flatMap((h) => under(h, p) ?? []);
/** How many are left if this one filter changes and the others stay. */
export const countIf = (hits: Hit[], p: Picked, change: Partial<Picked>) => narrow(hits, { ...p, ...change }).length;
