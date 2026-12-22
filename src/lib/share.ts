import { callName, formatNumber, formatRM } from "./format";
import type { MasterRow, Profile, Property } from "./types";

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

export type Listing = Pick<MasterRow, "title" | "project_name" | "area" | "city" | "state" | "transaction_type" | "asking_price" | "rental_price">;
const placeOf = (l: Listing) => [...new Set([l.project_name, l.area, l.city, l.state].filter(Boolean))].join(", ");

/** Prepared WhatsApp message to the listing agent. The user reviews it and presses send. */
export function agentMessage(l: Listing, me: Profile, ask: "availability" | "advertising") {
  const who = [me.agency_name, me.ren_number].filter(Boolean).join(", ");
  const details = [`Property: ${l.title}`, placeOf(l) && `Location: ${placeOf(l)}`, priceLabel(l) !== "–" && `Asking Price: ${priceLabel(l)}`].filter(Boolean).join("\n");
  const intro = `Hi, ${callName(me.full_name) || "I'm an agent"} here${who ? ` from ${who}` : ""}.`;
  return ask === "availability"
    ? `${intro}\n\nMay I check whether this property is still available?\n\n${details}\n\nIs co-agency and advertising allowed?\n\nThank you.`
    : `${intro}\n\nMay I have your permission to advertise this property?\n\n${details}\n\nIf yes, may I also use your photos?\n\nThank you.`;
}

/** One availability question about several listings of the same agent. */
export function agentListMessage(ls: Listing[], me: Profile) {
  if (ls.length === 1) return agentMessage(ls[0], me, "availability");
  const [intro] = agentMessage(ls[0], me, "availability").split("\n\n");
  const items = ls.map((l, i) => `${i + 1}. ${[l.title, placeOf(l), priceLabel(l) !== "–" && priceLabel(l)].filter(Boolean).join(", ")}`).join("\n");
  return `${intro}\n\nMay I check whether these properties are still available?\n\n${items}\n\nIs co-agency and advertising allowed for each?\n\nThank you.`;
}

/** Facts only: the other agent's contact, the unit address and the original text are left out. */
export function listingFacts(l: MasterRow) {
  const rows: [string, string | null | undefined | false][] = [
    ["Location", placeOf(l)], ["Price", priceLabel(l) !== "–" && priceLabel(l)], ["Type", l.category],
    ["Built-up", l.built_up_sqft != null && formatNumber(l.built_up_sqft, "sqft")],
    ["Land", l.land_sqft != null && `${formatNumber(l.land_sqft, "sqft")}${l.land_dimensions ? ` (${l.land_dimensions})` : ""}`],
    ["Bedrooms", l.bedrooms != null && String(l.bedrooms)], ["Bathrooms", l.bathrooms != null && String(l.bathrooms)], ["Parking", l.parking != null && String(l.parking)],
    ["Position", l.lot_position], ["Furnishing", l.furnishing], ["Renovation", l.renovation], ["Tenure", l.tenure], ["Lot", l.bumi_status],
  ];
  return [`*${l.title}*`, l.transaction_type, "", ...rows.filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`), "", `Ref: ${l.code}`].join("\n");
}
