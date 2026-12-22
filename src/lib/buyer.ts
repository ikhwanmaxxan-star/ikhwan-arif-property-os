import { formatNumber, formatRM, normalizePhone } from "./format.ts";
import { AREAS, parseSearch, PLACE_NAMES } from "./listing-text.ts";
import type { MasterRow } from "./types";

// Reads a buyer's message with fixed rules (no AI, nothing leaves the app), and scores listings against it.
export type Level = "must" | "prefer" | "ignore";
export type ReqKey = "location" | "price_max" | "price_min" | "category" | "storeys" | "bedrooms" | "bathrooms" | "parking" | "tenure" | "bumi_status" | "title_type" | "built_up" | "land"
  | "renovation" | "furnishing" | "lot_position" | "gated" | "lrt" | "mrt" | "school" | "hospital" | "extended" | "vacant" | "keyword" | "exclude" | "bmv";
/** Numbers are plain; choices and words are lists; a location is a list of places, each with its spellings. */
export type Req = { key: ReqKey; level: Level; value: number | string[] | string[][] };
export type Criteria = { txn: "For Sale" | "For Rent"; reqs: Req[]; flex: number; states?: string[] };
export type BuyerMessage = { criteria: Criteria; phone: string; name: string; timeline: string; financing: string };

export const REQ_LABEL: Record<ReqKey, string> = {
  location: "Location", price_max: "Maximum budget", price_min: "Minimum price", category: "Property type", storeys: "Storeys", bedrooms: "Bedrooms, at least", bathrooms: "Bathrooms, at least", parking: "Car parks, at least",
  tenure: "Tenure", bumi_status: "Lot status", title_type: "Title", built_up: "Built-up, at least", land: "Land, at least", bmv: "% below market, at least", renovation: "Renovation", furnishing: "Furnishing", lot_position: "Lot position",
  gated: "Gated and guarded", lrt: "Near LRT", mrt: "Near MRT", school: "Near school", hospital: "Near hospital", extended: "Extended", vacant: "Vacant soon", keyword: "Mentions", exclude: "Must not mention",
};
export const NUMBER_KEYS: ReqKey[] = ["price_max", "price_min", "storeys", "bedrooms", "bathrooms", "parking", "built_up", "land", "bmv"];
const FEATURES: [ReqKey, RegExp, string[]][] = [
  ["gated", /\b(gated|guarded|g ?& ?g|gng)\b/i, ["gated", "guarded", "g&g"]], ["lrt", /\blrt\b/i, ["lrt"]], ["mrt", /\bmrt\b/i, ["mrt"]],
  ["school", /\b(school|sekolah|sek ?men|srk)\b/i, ["school", "sekolah"]], ["hospital", /\bhospital\b/i, ["hospital"]],
  ["extended", /\b(kitchen )?exten(d(ed)?|sion)\b/i, ["extended", "extend", "extension"]], ["vacant", /\b(vacant( possession)?|vp|rumah kosong|unit kosong|kosong)\b/i, ["vacant", "kosong", "vp"]],
];
export const FEATURE_WORDS = Object.fromEntries(FEATURES.map(([k, , w]) => [k, w])) as Partial<Record<ReqKey, string[]>>;

const PREFER = /\b(prefer\w*|preferab\w*|lebih suka|kalau (?:boleh|ada|dapat)|nice to have|good to have|bonus|ideally|sebaiknya|optional)\b/i;
const NOT = /\b(?:tak ?(?:nak|mahu|mau)|x ?nak|tidak mahu|taknak|no|not|avoid|except|kecuali|elak(?:kan)?|jangan)\s+/i;
const PLACE_LABEL = /^\W*(?:area|areas|lokasi|location|locations|kawasan|sekitar|around|dekat|near)\b\s*[:\-–]?\s*/i;
const PLACE_END = /\b(?:budget|bajet|max\w*|min\w*|rm|below|under|bawah|atas|harga|price|double|single|triple|condo\w*|apartment|terrace|teres|landed|rumah|freehold|leasehold|non|bumi|bilik|corner|prefer\w*|tak ?nak|walking|jalan kaki)\b|\b\d+(?:\.\d+)?\s*(?:k|m|mil|ribu|juta|bilik|bed\w*|room\w*|sqft|r\d*b?)\b/i;
const PHONE = /(?<!\d)(?:\+?6)?0\d[\d -]{7,11}\d/;

/** Known areas and any place the message labels as an area. */
export function toPlace(name: string): string[] | null {
  const t = name.toLowerCase().replace(/[^\p{L}\p{N}' ]/gu, " ").replace(/\s+/g, " ").trim();
  if (t.length < 2 || t.length > 60) return null;
  return PLACE_NAMES.find((g) => g.includes(t)) ?? [t];
}

export function parseBuyer(raw: string): BuyerMessage {
  const phone = PHONE.exec(raw)?.[0].trim() ?? "";
  const text = raw.slice(0, 4000).replace(new RegExp(PHONE, "g"), " ");
  const reqs: Req[] = [], places: { level: Level; names: string[] }[] = [];
  const add = (key: ReqKey, level: Level, value: Req["value"]) => {
    const old = reqs.find((r) => r.key === key);
    if (!old) reqs.push({ key, level, value });
    else if (Array.isArray(old.value) && Array.isArray(value)) old.value = [...new Set([...(old.value as string[]), ...(value as string[])])];
  };
  const place = (level: Level, names: string[]) => { if (!places.some((p) => p.names[0] === names[0])) places.push({ level, names }); };
  let txn: Criteria["txn"] | undefined = /\b(wtr|want to rent|nak sewa|cari (?:rumah |bilik )?sewa|for rent|to rent|untuk disewa)\b/i.test(text) ? "For Rent" : /\b(wtb|want to buy|nak beli|cari beli)\b/i.test(text) ? "For Sale" : undefined;

  // One wish per piece, so "prefer renovated" does not soften the budget before it
  const pieces = text.replace(new RegExp(PREFER, "gi"), "\n$&").replace(new RegExp(NOT, "gi"), "\n$&").split(/[\n;•✅✔️]+|(?<!\d)[.](?=\s)/u).map((x) => x.replace(/\s+/g, " ").trim()).filter(Boolean);
  for (const piece of pieces) {
    const level: Level = PREFER.test(piece) ? "prefer" : "must";
    const no = NOT.exec(piece);
    // "not more than 600k" is a budget, and "non bumi" is not a refusal
    if (no?.index === 0 && !/^(?:no|not)\s+(?:more|less|lebih)/i.test(piece)) {
      const rest = piece.slice(no[0].length), f = parseSearch(rest).filters;
      if (f.tenure) add("tenure", "must", [f.tenure[0] === "Leasehold" ? "Freehold" : "Leasehold"]);
      if (f.bumi_status?.[0] === "Bumi Lot") add("bumi_status", "must", ["Non-Bumi Lot"]);
      const word = rest.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, " ").trim().split(/\s+/).slice(0, 2).join(" ");
      if (!f.tenure && !f.bumi_status && word.length >= 3) add("exclude", "must", [word]);
      continue;
    }
    let body = piece.replace(PREFER, " ");
    const label = PLACE_LABEL.exec(body);
    if (label) {
      const after = body.slice(label[0].length), end = PLACE_END.exec(after), names = end ? after.slice(0, end.index) : after;
      if (!FEATURES.some(([, re]) => re.test(names))) {
        for (const n of names.split(/\s*(?:[/,|&+]|\bor\b|\batau\b|\band\b|\bdan\b)\s*/i)) { const p = toPlace(n.replace(/\b(sahaja|saje|je|only|area|kawasan|shj)\b/gi, "")); if (p) place(level, p); }
        body = end ? after.slice(end.index) : "";
      }
    }
    for (const [key, re, words] of FEATURES) if (re.test(body)) { add(key, level === "must" && /\b(must|mesti|wajib)\b/i.test(body) ? "must" : "prefer", words); body = body.replace(re, " "); }
    const { filters: f, terms } = parseSearch(body);
    if (f.txn && (f.price_max ?? f.price_min) !== undefined) txn ??= f.txn;
    if (f.price_max !== undefined) add("price_max", level, f.price_max);
    if (f.price_min !== undefined) add("price_min", level, f.price_min);
    if (f.category) add("category", level, f.category);
    if (f.storeys_min) add("storeys", level, f.storeys_min);
    if (f.bedrooms_min) add("bedrooms", level, f.bedrooms_min);
    if (f.bathrooms_min) add("bathrooms", level, f.bathrooms_min);
    const cp = /\b(\d)\s*(?:car ?parks?|parkings?|parkir|cp)\b/i.exec(body);
    if (cp) add("parking", level, +cp[1]);
    if (f.built_up_sqft_min ?? f.size_min) add("built_up", level, (f.built_up_sqft_min ?? f.size_min)!);
    if (f.land_sqft_min) add("land", level, f.land_sqft_min);
    if (f.bmv_min) add("bmv", level, f.bmv_min);
    else if (/\b(bmv|(below|bawah) (market|harga pasaran|nilai pasaran))\b/i.test(body)) add("bmv", "prefer", 15);
    for (const k of ["tenure", "bumi_status", "title_type", "furnishing", "lot_position", "renovation"] as const) if (f[k]) add(k, level, f[k]);
    for (const t of terms) { const known = PLACE_NAMES.find((g) => g[0] === t[0]); if (known) place(level, known); }
    // Areas that have one spelling only
    const low = ` ${body.toLowerCase().replace(/[^\p{L}\p{N}']+/gu, " ")} `;
    const found = PLACE_NAMES.filter((g) => low.includes(` ${g[0]} `));
    for (const g of found) if (!found.some((o) => o !== g && o[0].includes(g[0]))) place(level, g);
  }
  const must = places.filter((p) => p.level === "must"), use = must.length ? must : places;
  if (use.length) reqs.push({ key: "location", level: must.length ? "must" : "prefer", value: use.map((p) => p.names) });
  const order = Object.keys(REQ_LABEL);
  reqs.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));

  const months = /\b(\d{1,2})\s*(?:bulan|months?|mths?)\b/i.exec(text), n = months && /\b(masuk|pindah|move|beli|buy|within|dalam)\b/i.test(text) ? +months[1] : 0;
  return {
    criteria: withStates({ txn: txn ?? "For Sale", reqs, flex: 0 }), phone,
    name: /(?:^|\n)\s*(?:nama|name|buyer|client)\s*[:\-–]\s*([\p{L}][\p{L}'@/. ]{1,60})/iu.exec(text)?.[1].trim() ?? "",
    timeline: /\b(urgent|segera|immediate(ly)?|asap)\b/i.test(text) && !n ? "Immediate" : !n ? "" : n <= 1 ? "Within 1 Month" : n <= 3 ? "1-3 Months" : n <= 6 ? "3-6 Months" : n <= 12 ? "6-12 Months" : "Over 12 Months",
    financing: /\bcash buyer\b/i.test(text) ? "Cash Buyer" : /\bloan (?:approved|lulus)\b/i.test(text) ? "Loan Approved" : "",
  };
}

/** The states of the wanted areas, so a nearby alternative stays in the same state. */
export function withStates(c: Criteria): Criteria {
  const want = (c.reqs.find((r) => r.key === "location")?.value ?? []) as string[][];
  const states = [...new Set(want.flatMap((g) => { const a = Object.entries(AREAS).find(([n]) => n.toLowerCase() === g[0]); return a?.[1] ? [a[1]] : []; }))];
  return { ...c, states: states.length ? states : undefined };
}

const title = (s: string) => (s.length <= 4 ? s.toUpperCase() : s.replace(/(^|\s)\p{L}/gu, (x) => x.toUpperCase()));
export const placeName = (g: string[]) => title(g[0]);
export function groupOf(c: string[]) {
  const landed = ["Terrace House", "Single Storey Terrace", "Double Storey Terrace", "Triple Storey Terrace", "Townhouse", "Semi-Detached", "Bungalow"], high = ["Condominium", "Apartment", "Serviced Residence", "Flat", "Studio"];
  const same = (l: string[]) => l.length === c.length && l.every((x) => c.includes(x));
  return same(landed) ? "Landed" : same(landed.slice(0, 4)) ? "Terrace house" : same(high) ? "High-rise" : c.join(" or ");
}
export function reqText(r: Req): string {
  if (r.key === "location") return (r.value as string[][]).map(placeName).join(", ");
  if (r.key === "price_max" || r.key === "price_min") return formatRM(r.value as number);
  if (r.key === "built_up" || r.key === "land") return formatNumber(r.value as number, "sqft");
  if (r.key === "bmv") return `${r.value}%`;
  if (typeof r.value === "number") return String(r.value);
  if (r.key === "category") return groupOf(r.value as string[]);
  return FEATURE_WORDS[r.key] ? "Yes" : (r.value as string[]).join(" or ");
}

// ---------------------------------------------------------------- scoring
/** bmv: percent below completed sales, from the radar. */
export type Scored = MasterRow & { bmv?: number | null };
export type Candidate = Scored & { group: "pass" | "check" | "near"; miss: ReqKey[]; unknown: ReqKey[]; main_image_path: string | null };
export type Line = { state: "yes" | "no" | "unknown"; text: string };
export const WEIGHTS = { location: 30, budget: 25, type: 15, rooms: 10, tenure: 10, size: 5, extras: 5 };
const PART: Partial<Record<ReqKey, keyof typeof WEIGHTS>> = { location: "location", price_max: "budget", price_min: "budget", category: "type", storeys: "type", bedrooms: "rooms", bathrooms: "rooms", tenure: "tenure", bumi_status: "tenure", title_type: "tenure", built_up: "size", land: "size" };

const wordIn = (text: string, w: string) => (w.length < 3 ? new RegExp(`(?<![a-z0-9])${w.replace(/[^a-z0-9]/g, "")}(?![a-z0-9])`).test(text) : text.includes(w));
/** Same tests as buyer_test() in the database: true, false, or null when the listing does not say. */
export function testReq(r: Req, l: Scored, c: Criteria): boolean | null {
  const price = c.txn === "For Rent" ? l.rental_price : l.asking_price, n = r.value as number, list = r.value as string[];
  const least = (v: number | null) => (v == null ? null : v >= n), one = (v: string | null) => (v == null ? null : list.includes(v));
  const placeText = (l.place_text ?? [l.code, l.title, l.project_name, l.full_address, l.street, l.area, l.district, l.city, l.state, l.postcode].map((x) => x ?? "").join(" ")).toLowerCase();
  const all = `${placeText} ${l.category ?? ""} ${l.subtype ?? ""} ${l.facing ?? ""} ${l.agent_name ?? ""} ${l.agency_name ?? ""} ${l.source_channel ?? ""} ${l.description ?? ""}`.toLowerCase();
  switch (r.key) {
    case "price_max": return price == null ? null : price <= Math.round(n * (1 + Math.min(c.flex, 50) / 100));
    case "price_min": return least(price);
    case "bedrooms": case "bathrooms": case "parking": return least(l[r.key]);
    case "built_up": return least(l.built_up_sqft);
    case "land": return least(l.land_sqft);
    case "bmv": return c.txn === "For Rent" ? null : least(l.bmv ?? null);
    case "storeys": return l.storeys == null ? null : Math.floor(l.storeys) === n;
    case "category": case "tenure": case "bumi_status": case "title_type": case "furnishing": case "renovation": case "lot_position": return one(l[r.key]);
    case "location": return (r.value as string[][]).some((g) => g.some((w) => wordIn(placeText, w))) ? true : l.area ?? l.city ?? l.district ?? l.project_name ? false : null;
    case "exclude": return !list.some((w) => wordIn(all, w));
    default: return list.some((w) => wordIn(all, w)) || null;
  }
}

function lineFor(r: Req, ok: boolean | null, l: Scored, c: Criteria): string {
  const want = reqText(r), price = c.txn === "For Rent" ? l.rental_price : l.asking_price, n = r.value as number;
  if (r.key === "bmv") return ok === null ? "No completed sales to compare the price with" : `Price ${l.bmv! < 0 ? `${Math.round(-l.bmv!)}% above` : `${Math.round(l.bmv!)}% below`} completed sales`;
  if (ok === null) return `${REQ_LABEL[r.key].replace(", at least", "")} not stated`;
  switch (r.key) {
    case "price_max": { const d = n - price!; return d > 0 ? `Below budget by ${formatRM(d)}` : d === 0 ? "Exactly on budget" : `Over budget by ${formatRM(-d)}`; }
    case "price_min": return ok ? `Above ${want}` : `Below ${want}`;
    case "location": return ok ? `In ${placeName((r.value as string[][]).find((g) => testReq({ ...r, value: [g] }, l, c))!)}` : `In ${l.area ?? l.city ?? l.project_name}, not ${want}`;
    case "bedrooms": return `${l.bedrooms} bedrooms`;
    case "bathrooms": return `${l.bathrooms} bathrooms`;
    case "parking": return `${l.parking} car parks`;
    case "storeys": return `${l.storeys} storey`;
    case "built_up": return `Built-up ${formatNumber(l.built_up_sqft, "sqft")}`;
    case "land": return `Land ${formatNumber(l.land_sqft, "sqft")}`;
    case "category": case "tenure": case "bumi_status": case "title_type": case "furnishing": case "renovation": case "lot_position": return l[r.key]!;
    case "exclude": return ok ? `No mention of ${want}` : `Mentions ${want}`;
    case "keyword": return `Mentions ${want}`;
    default: return REQ_LABEL[r.key];
  }
}

/**
 * Each part of the request counts by its weight; parts that were not asked about are left out and the rest scaled up.
 * Unstated facts earn nothing, so a listing is never scored higher than what is known.
 */
export function scoreListing(l: Scored, c: Criteria) {
  const used = c.reqs.filter((r) => r.level !== "ignore").map((r) => ({ r, ok: testReq(r, l, c) }));
  const parts = new Map<keyof typeof WEIGHTS, number[]>();
  for (const { r, ok } of used) {
    let v = ok ? 1 : 0;
    const price = c.txn === "For Rent" ? l.rental_price : l.asking_price;
    if (r.key === "price_max" && ok && price! > (r.value as number)) v = 0.5;  // only inside the flexibility the user allowed
    const part = PART[r.key] ?? "extras";
    parts.set(part, [...(parts.get(part) ?? []), v]);
  }
  let got = 0, of = 0;
  for (const [k, vs] of parts) { of += WEIGHTS[k]; got += WEIGHTS[k] * (vs.reduce((a, b) => a + b, 0) / vs.length); }
  const lines: Line[] = used.map(({ r, ok }) => ({ state: ok === null ? "unknown" : ok ? "yes" : "no", text: lineFor(r, ok, l, c) }));
  if (l.property_id === null && (l.availability !== "Available" || !l.verified_at)) lines.push({ state: "unknown", text: "Availability needs confirmation" });
  const score = of ? Math.floor((got / of) * 100) : 0;
  const broken = used.some(({ r, ok }) => r.level === "must" && ok === false), unsure = used.some(({ r, ok }) => r.level === "must" && ok === null);
  const group = broken ? "alternative" : unsure ? "verify" : score >= 90 ? "excellent" : score >= 75 ? "good" : "alternative";
  const relaxed = used.filter(({ r, ok }) => ok === false && r.level === "must").map(({ r }) => REQ_LABEL[r.key].replace(", at least", ""));
  const rank = { yes: 0, no: 1, unknown: 2 };
  return { score, group, relaxed, lines: lines.sort((a, b) => rank[a.state] - rank[b.state]) } as const;
}
export type Match = ReturnType<typeof scoreListing>;

/** Saved to the lead's own fields too, so the CRM stays searchable. */
export function leadFields(c: Criteria, categories: readonly string[]) {
  const v = (k: ReqKey) => c.reqs.find((r) => r.key === k && r.level !== "ignore")?.value;
  const cat = v("category") as string[] | undefined;
  const crm: Record<string, string> = { "Serviced Residence": "Serviced Apartment", "Semi-Detached": "Semi-D", Shoplot: "Shop House", "Single Storey Terrace": "Terrace House", "Double Storey Terrace": "Terrace House", "Triple Storey Terrace": "Terrace House" };
  const kinds = [...new Set((cat ?? []).map((x) => crm[x] ?? x))];
  return {
    preferred_location: ((v("location") as string[][] | undefined) ?? []).map(placeName).join(", ").slice(0, 300) || null,
    preferred_property_type: kinds.length === 1 && categories.includes(kinds[0]) ? kinds[0] : null,
    budget_min: null, budget_max: (v("price_max") as number) ?? null, preferred_bedrooms: (v("bedrooms") as number) ?? null, preferred_bathrooms: (v("bathrooms") as number) ?? null,
  };
}
export const samePhone = (a: string, b: string) => normalizePhone(a) === normalizePhone(b);

/** Requirements for a lead that was typed into the CRM form and has no saved search yet. */
export function fromLead(l: { category: string; preferred_location: string | null; preferred_property_type: string | null; budget_min: number | null; budget_max: number | null; preferred_bedrooms: number | null; preferred_bathrooms: number | null; furnishing_preference: string | null }): Criteria {
  const reqs: Req[] = [];
  const places = (l.preferred_location ?? "").split(/[,/&]|\bor\b|\batau\b/i).flatMap((x) => { const p = toPlace(x); return p ? [p] : []; });
  if (places.length) reqs.push({ key: "location", level: "must", value: places.slice(0, 20) });
  if (l.budget_max) reqs.push({ key: "price_max", level: "must", value: l.budget_max });
  if (l.budget_min) reqs.push({ key: "price_min", level: "prefer", value: l.budget_min });
  const kind = l.preferred_property_type && parseSearch(l.preferred_property_type).filters.category;
  if (kind) reqs.push({ key: "category", level: "must", value: kind });
  if (l.preferred_bedrooms) reqs.push({ key: "bedrooms", level: "must", value: l.preferred_bedrooms });
  if (l.preferred_bathrooms) reqs.push({ key: "bathrooms", level: "prefer", value: l.preferred_bathrooms });
  if (l.furnishing_preference && l.furnishing_preference !== "Any") reqs.push({ key: "furnishing", level: "prefer", value: [l.furnishing_preference] });
  return withStates({ txn: l.category === "Tenant" ? "For Rent" : "For Sale", reqs, flex: 0 });
}
