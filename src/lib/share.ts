import { formatNumber, formatRM } from "./format";
import type { Profile, Property } from "./types";

export function priceLabel(p: Pick<Property, "transaction_type" | "asking_price" | "rental_price">) {
  const sale = p.transaction_type !== "For Rent" && p.asking_price != null ? formatRM(p.asking_price) : null;
  const rent = p.transaction_type !== "For Sale" && p.rental_price != null ? `${formatRM(p.rental_price)}/month` : null;
  return [sale, rent].filter(Boolean).join(" · ") || "–";
}

/** Public-safe listing text: never includes owner details, the unit address or private notes. */
export function marketingText(p: Property, agent: Profile) {
  const lines = (rows: [string, string | null | undefined | false][]) => rows.filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`);
  const place = [...new Set([p.project_name, p.area, p.city, p.state].filter(Boolean))].join(", ");
  const contact = [
    agent.full_name && [agent.full_name, agent.ren_number].filter(Boolean).join(" · "),
    agent.agency_name,
    agent.phone,
  ].filter(Boolean);
  return [
    `*${p.title}*`,
    `${p.transaction_type} | ${p.category}`,
    "",
    ...lines([
      ["Location", place],
      ["Asking price", p.transaction_type !== "For Rent" && p.asking_price != null && formatRM(p.asking_price)],
      ["Rental", p.transaction_type !== "For Sale" && p.rental_price != null && `${formatRM(p.rental_price)}/month`],
      ["Built-up", p.built_up_sqft != null && formatNumber(p.built_up_sqft, "sqft")],
      ["Land size", p.land_sqft != null && formatNumber(p.land_sqft, "sqft")],
      ["Bedrooms", p.bedrooms != null && String(p.bedrooms)],
      ["Bathrooms", p.bathrooms != null && String(p.bathrooms)],
      ["Parking", p.parking != null && String(p.parking)],
      ["Furnishing", p.furnishing],
      ["Tenure", p.tenure],
      ["Title", p.title_type],
      ["Maintenance", p.maintenance_fee != null && `${formatRM(p.maintenance_fee)}/month`],
    ]),
    ...(p.description ? ["", p.description] : []),
    ...(p.video_url ? ["", `Video: ${p.video_url}`] : []),
    ...(contact.length ? ["", "For viewing, contact:", ...contact] : []),
    "",
    `Ref: ${p.code}`,
  ].join("\n");
}
