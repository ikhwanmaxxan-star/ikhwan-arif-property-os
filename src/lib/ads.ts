import { AD_PLATFORMS, VERIFY_DAYS, type AdPlatform } from "./constants.ts";
import { formatNumber, formatRM, normalizePhone } from "./format.ts";
import type { MasterRow, Profile } from "./types";

/** Listing facts an ad may use, plus the private details it must not contain. */
export type AdListing = Pick<MasterRow, "code" | "title" | "project_name" | "area" | "city" | "state" | "category" | "transaction_type" | "asking_price" | "rental_price"
  | "built_up_sqft" | "land_sqft" | "land_dimensions" | "bedrooms" | "bathrooms" | "parking" | "furnishing" | "renovation" | "tenure" | "lot_position" | "maintenance_fee"
  | "description" | "property_id" | "archived" | "availability" | "verified_at" | "ad_permission" | "photo_permission">;
export type Secrets = { names: string[]; phones: string[]; refs: string[] };
type Me = Pick<Profile, "full_name" | "ren_number" | "agency_name" | "phone">;

/** What an ad needs before it can be prepared. The database applies the same rules in ad_ready(). */
export function adChecklist(l: AdListing, expired = false, now = Date.now()) {
  const own = l.property_id !== null;
  const price = l.transaction_type === "For Rent" ? l.rental_price : l.asking_price;
  const fresh = own || (l.verified_at !== null && now - Date.parse(l.verified_at) <= VERIFY_DAYS * 864e5);
  return [
    { ok: l.availability === "Available" && fresh && !l.archived && !expired, label: "Unit confirmed available",
      fix: l.archived ? "The listing is archived" : expired ? "The listing has expired. Set a new expiry date" : l.availability === "Available" ? `Last confirmed more than ${VERIFY_DAYS} days ago` : `Status is ${l.availability}` },
    { ok: l.ad_permission === "Allowed", label: "Advertising allowed", fix: "Ask the agent, then set Advertising permission to Allowed" },
    { ok: own || l.photo_permission === "Allowed", label: "Photos allowed", fix: "Ask the agent, then set Photo permission to Allowed" },
    { ok: Boolean(price && (l.area ?? l.city)), label: "Price and location filled in", fix: "Edit the listing and add the price and area" },
  ];
}

const FULL = `*{title}*
{deal_ms}

{price_ms}
Lokasi: {location}

{details_ms}

{description}

Berminat? WhatsApp saya untuk viewing.
{name}
{ren}
{agency}
{phone}
{whatsapp}

Ref: {ref}`;
const PORTAL = `{title}

{deal} in {location}
{price}

{details}

{description}

For viewing, contact:
{name}
{ren}
{agency}

Ref: {ref}`;
export const DEFAULT_TEMPLATES: Record<AdPlatform, string> = {
  Facebook: `🏡 ${FULL.replace("*{title}*", "{title}").replace("{price_ms}\nLokasi: ", "💰 {price_ms}\n📍 ").replace("{phone}", "📞 {phone}")}`,
  PropertyGuru: PORTAL,
  iProperty: PORTAL,
  Mudah: FULL.replace("*{title}*", "{title}").replace("\n{whatsapp}", ""),
  WhatsApp: FULL.replace("\n{phone}", ""),
};

export const PLACEHOLDERS: [string, string][] = [
  ["title", "Listing title"], ["deal", "For Sale or For Rent"], ["deal_ms", "Untuk Dijual or Untuk Disewa"], ["price", "Price in English"], ["price_ms", "Price in Malay"],
  ["location", "Project, area and state"], ["details", "All facts, English"], ["details_ms", "All facts, Malay"], ["type", "Property type"],
  ["size", "Built-up"], ["land", "Land size"], ["bedrooms", "Bedrooms"], ["bathrooms", "Bathrooms"], ["parking", "Car parks"], ["furnishing", "Furnishing"], ["tenure", "Tenure"],
  ["description", "Your description (your own listings only)"], ["name", "Your name"], ["ren", "Your REN number"], ["agency", "Your agency"], ["phone", "Your phone"], ["whatsapp", "Your WhatsApp link"], ["ref", "Listing code"],
];
export const unknownPlaceholders = (body: string) => [...new Set([...body.matchAll(/\{([^{}\n]*)\}/g)].map((m) => m[1]).filter((k) => !PLACEHOLDERS.some(([p]) => p === k)))];

const PHONE = /(?<!\d)(?:\+?6)?0[1-9][\d -]{6,11}\d/g;
const LINK = /(?:https?:\/\/|www\.|t\.me\/|wa\.me\/)\S+|\b[\w.+-]+@[\w-]+\.[\w.]+/gi;
const word = (s: string) => new RegExp(`(?<![\\p{L}\\d])${s.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+")}(?![\\p{L}\\d])`, "iu");

/** Titles copied from an agent's message sometimes carry their contact. */
function clean(text: string, s: Secrets) {
  let t = text.replace(LINK, " ").replace(PHONE, " ");
  for (const x of [...s.names, ...s.refs]) t = t.replace(new RegExp(word(x), "giu"), " ");
  return t.replace(/\s+/g, " ").replace(/^[\s,|/-]+|[\s,|/-]+$/g, "");
}

const MS: Record<string, string> = { Freehold: "Freehold (pegangan kekal)", Leasehold: "Leasehold (pajakan)", "Fully Furnished": "Berperabot penuh", "Partially Furnished": "Separa berperabot", Unfurnished: "Tiada perabot",
  Renovated: "Sudah diubah suai", "Partially Renovated": "Separa diubah suai", Original: "Asal" };

function values(l: AdListing, me: Me, s: Secrets): Record<string, string> {
  const price = (month: string) => [l.transaction_type !== "For Rent" && l.asking_price && formatRM(l.asking_price), l.transaction_type !== "For Sale" && l.rental_price && `${formatRM(l.rental_price)}${month}`].filter(Boolean).join(" / ");
  const size = l.built_up_sqft ? formatNumber(l.built_up_sqft, "sqft") : "";
  const land = l.land_sqft ? `${formatNumber(l.land_sqft, "sqft")}${l.land_dimensions ? ` (${l.land_dimensions})` : ""}` : "";
  const n = (v: number | null) => (v == null ? "" : String(v));
  const rows: [string, string, string | null][] = [
    ["Type", "Jenis", l.category], ["Built-up", "Keluasan binaan", size], ["Land", "Keluasan tanah", land], ["Bedrooms", "Bilik tidur", n(l.bedrooms)], ["Bathrooms", "Bilik air", n(l.bathrooms)],
    ["Car parks", "Parkir", n(l.parking)], ["Position", "Kedudukan", l.lot_position], ["Furnishing", "Perabot", l.furnishing], ["Renovation", "Ubah suai", l.renovation], ["Tenure", "Pegangan", l.tenure],
    ["Maintenance fee", "Yuran penyelenggaraan", l.maintenance_fee ? `${formatRM(l.maintenance_fee)}` : ""],
  ];
  const known = rows.filter(([, , v]) => v);
  return {
    title: clean(l.title, s), ref: l.code, type: l.category ?? "", size, land, bedrooms: n(l.bedrooms), bathrooms: n(l.bathrooms), parking: n(l.parking), furnishing: l.furnishing ?? "", tenure: l.tenure ?? "",
    deal: l.transaction_type, deal_ms: { "For Sale": "Untuk Dijual", "For Rent": "Untuk Disewa" }[l.transaction_type] ?? "Untuk Dijual / Disewa",
    price: price("/month"), price_ms: price(" sebulan"),
    location: [...new Set([l.project_name && clean(l.project_name, s), l.area, l.city, l.state].filter(Boolean))].join(", "),
    details: known.map(([k, , v]) => `• ${k}: ${v}`).join("\n"), details_ms: known.map(([, k, v]) => `• ${k}: ${MS[v!] ?? v}`).join("\n"),
    // Another agent's wording is theirs, and usually holds their contact
    description: l.property_id ? (l.description ?? "").trim() : "",
    name: me.full_name ?? "", ren: me.ren_number ?? "", agency: me.agency_name ?? "", phone: me.phone ?? "", whatsapp: me.phone ? `https://wa.me/${normalizePhone(me.phone)}` : "",
  };
}

/** Fills a template. A line whose fact is unknown is left out, never guessed. */
export function fillTemplate(body: string, l: AdListing, me: Me, s: Secrets) {
  const v = values(l, me, s);
  return body.split("\n").flatMap((line) => {
    const used = [...line.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
    return used.length && used.some((k) => !v[k]) ? [] : [line.replace(/\{(\w+)\}/g, (_, k: string) => v[k])];
  }).join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

/** Checked again on the text as edited. "block" stops copying, "warn" only informs. */
export function adProblems(text: string, me: Me, s: Secrets) {
  const mine = normalizePhone(me.phone), block: string[] = [], warn: string[] = [];
  const theirs = s.phones.map(normalizePhone).filter((p) => p && p !== mine);
  for (const m of new Set(text.match(PHONE) ?? [])) if (normalizePhone(m) !== mine) (theirs.includes(normalizePhone(m)) || mine ? block : warn).push(`Phone number ${m.trim()} is not yours`);
  for (const r of s.refs) if (word(r).test(text)) block.push(`"${r}" belongs to the other agent`);
  if (/(?:t\.me|telegram\.me)\//i.test(text)) block.push("It contains a Telegram link");
  for (const n of s.names) if (word(n).test(text)) warn.push(`The name "${n}" appears`);
  if (me.ren_number && !text.includes(me.ren_number)) warn.push("Your REN number is missing");
  if (me.agency_name && !text.includes(me.agency_name)) warn.push("Your agency name is missing");
  return { block, warn };
}

/** The other side's name, agency, phone and REN, minus anything that is also the user's own. */
export function secretsOf(x: { names: (string | null | undefined)[]; phones: (string | null | undefined)[]; refs: (string | null | undefined)[] }, me: Me): Secrets {
  const own = [me.full_name, me.agency_name, me.ren_number].map((v) => v?.trim().toLowerCase());
  const keep = (list: (string | null | undefined)[], min: number) => list.flatMap((v) => (v && v.trim().length >= min && !own.includes(v.trim().toLowerCase()) ? [v.trim()] : []));
  return { names: keep(x.names, 3), phones: keep(x.phones, 6), refs: keep(x.refs, 4) };
}

export const isPlatform = (v: string): v is AdPlatform => (AD_PLATFORMS as readonly string[]).includes(v);
