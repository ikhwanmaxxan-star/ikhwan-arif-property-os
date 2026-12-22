import "server-only";
import { cache } from "react";
import { fromLead, scoreListing, type Criteria, type Match, type Scored } from "./buyer";
import { requireUser } from "./supabase/server";
import { criteriaSchema } from "./validation";

type Buyer = { id: string; name: string; classification: string; criteria: Criteria };
export type Fit = Omit<Buyer, "criteria"> & { match: Match };

/** The owner's open buyers and tenants with at least one requirement: the saved search, or else the fields on the lead. */
export const openBuyers = cache(async (): Promise<Buyer[]> => {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("leads").select("id, full_name, classification, category, preferred_location, preferred_property_type, budget_min, budget_max, preferred_bedrooms, preferred_bathrooms, furnishing_preference, buyer_searches(criteria)")
    .in("category", ["Buyer", "Tenant"]).not("status", "in", "(Converted,Lost)").order("updated_at", { ascending: false }).limit(300);
  if (error) throw new Error(`Could not load buyers: ${error.message}`);
  return data.flatMap((l) => {
    const search = Array.isArray(l.buyer_searches) ? l.buyer_searches[0] : l.buyer_searches;
    const c = criteriaSchema.safeParse(search?.criteria ?? fromLead(l));
    // Without an area or a budget nearly everything would fit
    return c.success && c.data.reqs.some((r) => r.level === "must" && (r.key === "location" || r.key === "price_max")) ? [{ id: l.id, name: l.full_name, classification: l.classification, criteria: c.data as Criteria }] : [];
  });
});

/** Buyers with no mandatory requirement broken by this listing, best first. */
export function buyersFor(l: Scored, buyers: Buyer[]): Fit[] {
  return buyers.flatMap(({ criteria, ...b }) => {
    if (l.transaction_type !== "For Sale / Rent" && l.transaction_type !== criteria.txn) return [];
    const match = scoreListing(l, criteria);
    return match.relaxed.length ? [] : [{ ...b, match }];
  }).sort((a, b) => Number(a.match.group === "verify") - Number(b.match.group === "verify") || b.match.score - a.match.score);
}
