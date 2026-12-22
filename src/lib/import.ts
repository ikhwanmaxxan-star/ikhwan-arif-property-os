// Turns rows from a file, or a block of pasted messages, into Master List records.
// Fixed rules only. Anything that cannot be read stays blank and is named in the review note.
import * as C from "./constants.ts";
import { parseListing } from "./listing-text.ts";

export type Cell = string | number | boolean | Date | null | undefined;
export type Sheet = { name: string; headers: string[]; rows: Cell[][] };
export type Fields = Record<string, string>;
export type Draft = { row: number; fields: Fields; review: string[]; error?: string };
export type Defaults = { source_channel?: string; posted_on?: string; transaction_type?: string };

export const MAX_ROWS = 10_000;

/** Every field a column can go to, with the headings that are recognised by themselves. */
export const IMPORT_FIELDS: { key: string; label: string; also: string }[] = [
  { key: "title", label: "Property name", also: "title|name|property|property title|listing|listing title|listing name|nama|nama hartanah|tajuk|headline" },
  { key: "description", label: "Full listing text", also: "description|details|remarks|message|text|caption|content|butiran|keterangan|penerangan|listing text|original description" },
  { key: "project_name", label: "Project name", also: "project|projek|nama projek|building|building name|development|condo name|taman" },
  { key: "category", label: "Property type", also: "type|category|property category|jenis|jenis hartanah|kategori" },
  { key: "subtype", label: "Subtype", also: "sub type|property subtype|layout" },
  { key: "transaction_type", label: "Sale or rent", also: "transaction|transaction type|sale rent|sale/rent|for|listing type|urusan|jual sewa|jual/sewa" },
  { key: "asking_price", label: "Asking price", also: "price|asking|selling price|sale price|harga|harga jual|harga jualan|price rm|asking price rm|harga rm" },
  { key: "rental_price", label: "Rental per month", also: "rental|rent|sewa|harga sewa|rental price|monthly rent|rental rm|sewa bulanan" },
  { key: "area", label: "Area", also: "location|lokasi|kawasan|neighbourhood|area name" },
  { key: "state", label: "State", also: "negeri" }, { key: "district", label: "District", also: "daerah" }, { key: "city", label: "City", also: "bandar|town" },
  { key: "street", label: "Street", also: "jalan|road" }, { key: "postcode", label: "Postcode", also: "poskod|zip|postal code" },
  { key: "full_address", label: "Full address", also: "address|alamat|alamat penuh|property address" },
  { key: "maps_url", label: "Google Maps link", also: "map|maps|google maps|google map|waze" },
  { key: "built_up_sqft", label: "Built-up size", also: "built up|builtup|bu|build up|size|saiz|keluasan|sqft|built up sqft|built up size sqft|floor area|luas binaan" },
  { key: "land_sqft", label: "Land size", also: "land|land area|la|lot size|land sqft|luas tanah|land size sqft|keluasan tanah" },
  { key: "land_dimensions", label: "Land dimensions", also: "dimension|dimensions|lot dimension|ukuran" },
  { key: "bedrooms", label: "Bedrooms", also: "bedroom|bed|beds|room|rooms|bilik|bilik tidur|br" },
  { key: "bathrooms", label: "Bathrooms", also: "bathroom|bath|baths|bilik air|toilet|tandas" },
  { key: "parking", label: "Car parks", also: "car park|carpark|carparks|parkings|parkir|cp" },
  { key: "floor_level", label: "Floor level", also: "floor|level|tingkat|aras" }, { key: "storeys", label: "Storeys", also: "storey|no of storeys|bilangan tingkat" },
  { key: "furnishing", label: "Furnishing", also: "furnish|furnished|perabot" }, { key: "renovation", label: "Renovation", also: "renovated|reno|ubahsuai" },
  { key: "condition", label: "Condition", also: "property condition|keadaan" }, { key: "facing", label: "Facing", also: "direction|menghadap|view" },
  { key: "lot_position", label: "Lot position", also: "lot|lot type|position|unit type|corner" },
  { key: "tenure", label: "Tenure", also: "hold|pegangan|freehold leasehold" }, { key: "lease_expiry", label: "Lease expiry year", also: "lease expiry|lease until|tamat pajakan|expiry" },
  { key: "bumi_status", label: "Bumi status", also: "bumi|bumi lot|bumi non bumi|lot bumi" }, { key: "title_type", label: "Title", also: "title type|geran|jenis geran" },
  { key: "maintenance_fee", label: "Maintenance fee", also: "maintenance|service charge|penyelenggaraan" },
  { key: "advertised_market_value", label: "Advertised value", also: "market value|mv|bank value|nilai pasaran|valuation" },
  { key: "estimated_market_value", label: "Checked value", also: "estimated market value|estimated value" },
  { key: "negotiable", label: "Negotiable", also: "nego|boleh runding" },
  { key: "agent_name", label: "Agent name", also: "agent|ejen|contact person|contact name|negotiator|ren name|pic|person in charge" },
  { key: "agent_phone", label: "Agent phone", also: "phone|contact|contact number|contact no|phone number|phone no|hp|h/p|tel|telefon|no telefon|no phone|whatsapp|whatsapp number|mobile|agent contact" },
  { key: "agent_ren", label: "Agent REN", also: "ren|ren number|ren no" }, { key: "agency_name", label: "Agency", also: "agensi|company|agency name|syarikat" },
  { key: "owner_direct", label: "Direct from owner", also: "owner direct|direct owner" },
  { key: "coa_status", label: "Co-agency", also: "coa|co agency|coagency|co agent|cobroke|co broke|coa status" },
  { key: "ad_permission", label: "Advertising permission", also: "advertising|ads|can advertise|boleh iklan|iklan|ad permission" },
  { key: "commission", label: "Commission sharing", also: "comm|commission|komisen|commission split" },
  { key: "availability", label: "Availability", also: "status|listing status|available|availability status" },
  { key: "source_channel", label: "Telegram channel or source", also: "source|channel|telegram|telegram channel|sumber|group" },
  { key: "source_url", label: "Original message link", also: "link|url|message link|telegram link|source link|source url|pautan" },
  { key: "posted_on", label: "Date posted", also: "date|posted|tarikh|posting date|post date|listed date|date listed" },
  { key: "video_url", label: "Video link", also: "video|youtube|tiktok" },
  { key: "ref", label: "Your reference number", also: "ref|reference|ref no|listing id|property id|id|code|kod|no rujukan" },
];
const LABEL = Object.fromEntries(IMPORT_FIELDS.map((f) => [f.key, f.label]));
export const norm = (s: string) => s.toLowerCase().replace(/\((.*?)\)/g, " $1 ").replace(/[^a-z0-9/]+/g, " ").trim();

/** Which field each column goes to. "" means the column is left out. Each field is used once. */
export function guessMapping(headers: string[], known: { key: string; label: string; also: string }[] = IMPORT_FIELDS): string[] {
  const used = new Set<string>();
  const out = headers.map(() => "");
  const claim = (test: (h: string, f: (typeof known)[number]) => boolean) => headers.forEach((raw, i) => {
    const h = norm(raw);
    if (out[i] || !h) return;
    const f = known.find((x) => !used.has(x.key) && test(h, x));
    if (f) { out[i] = f.key; used.add(f.key); }
  });
  claim((h, f) => h === norm(f.label) || h === norm(f.key));
  claim((h, f) => { const also = f.also.split("|"); return also.includes(h) || also.includes(h.replace(/\//g, " ").replace(/ +/g, " ").trim()); });
  return out;
}

// ---------------------------------------------------------------- reading files
/** Quoted fields, line breaks inside quotes, and comma, semicolon or tab as the separator. */
export function parseCsv(text: string): string[][] {
  const s = text.replace(/^\uFEFF/, "");
  const first = s.slice(0, 5000).replace(/"(?:[^"]|"")*"/g, "").split(/\r?\n/)[0];
  const sep = [",", ";", "\t"].map((c) => [c, first.split(c).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (s[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (c === '"' && !cell.trim()) { quoted = true; cell = ""; }
    else if (c === sep) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

/** The heading row is the first one with at least two filled cells; titles above it are skipped. */
export function toSheet(name: string, data: Cell[][]): Sheet | null {
  const filled = (r: Cell[]) => r.filter((c) => c !== null && c !== undefined && String(c).trim() !== "").length;
  let at = data.findIndex((r) => filled(r) >= 2);
  if (at < 0) at = data.findIndex((r) => filled(r) === 1);
  if (at < 0) return null;
  const headers = data[at].map((c) => String(c ?? "").trim());
  return { name, headers, rows: data.slice(at + 1).filter((r) => filled(r) > 0) };
}

export function sheetFromJson(name: string, text: string): Sheet {
  let data: unknown;
  try { data = JSON.parse(text.replace(/^\uFEFF/, "")); } catch { throw new Error("This JSON file is damaged or incomplete."); }
  const o = data as Record<string, unknown>;
  if (o && !Array.isArray(o) && (Array.isArray(o.messages) || (o.chats && typeof o.chats === "object")))
    throw new Error("This is a Telegram chat export. Telegram does not allow copying whole channels. Forward listings to your bot, or ask the channel's admin for an Excel or CSV list.");
  const list = Array.isArray(data) ? data : o && typeof o === "object" ? Object.values(o).find(Array.isArray) : undefined;
  const items = (list as unknown[] | undefined)?.filter((x): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x));
  if (!items?.length) throw new Error("No list of listings was found in this JSON file.");
  const headers = [...new Set(items.slice(0, MAX_ROWS).flatMap((x) => Object.keys(x)))];
  return { name, headers, rows: items.map((x) => headers.map((h) => {
    const v = x[h];
    return v === null || v === undefined ? null : typeof v === "object" ? (Array.isArray(v) ? v.filter((y) => typeof y !== "object").join(", ") : null) : (v as Cell);
  })) };
}

// ---------------------------------------------------------------- reading values
const UNIT: Record<string, number> = { k: 1e3, ribu: 1e3, rb: 1e3, m: 1e6, mil: 1e6, million: 1e6, juta: 1e6, jt: 1e6 };
export function amount(v: Cell): number | null {
  if (typeof v === "number") return v;
  const s = String(v).toLowerCase().replace(/,(?=\d{3}(?!\d))/g, "").replace(/\s+/g, " ").trim();
  const m = /^(?:rm|myr)?\s*(\d+(?:\.\d+)?)\s*(k|ribu|rb|million|mil|m|juta|jt)?\s*(?:\/?-)?\s*(?:(?:nego\w*|nett?|only|(?:\/|per )\s*(?:month|mth|bulan)|sq\.? ?ft|sqft|sf|kps)\.?\s*)*$/.exec(s);
  return m ? Math.round(Number(m[1]) * (UNIT[m[2] ?? ""] ?? 1) * 100) / 100 : null;
}
const YES = /^(y|yes|ya|true|1|boleh|ok|okay|allowed|open|can|✓|✔|ada)$/i, NO = /^(n|no|tidak|tak|false|0|tak boleh|tidak boleh|not allowed|closed|x|tiada)$/i;
export const EMPTY = /^(|-+|–|n\/?a|nil|null|none|unknown|tbc|tba|\?+)$/i;
const MONEY = ["asking_price", "rental_price", "maintenance_fee", "advertised_market_value", "estimated_market_value"];
const LIMIT: Record<string, number> = { title: 200, project_name: 200, subtype: 100, full_address: 500, street: 200, area: 120, district: 120, city: 120, land_dimensions: 40, floor_level: 30, facing: 60, agent_name: 160, agency_name: 160, agent_ren: 40, commission: 200, source_channel: 160, description: 8000, ref: 100 };
const CHOICES: Record<string, readonly string[]> = {
  category: C.MASTER_CATEGORIES, transaction_type: C.TRANSACTION_TYPES, state: C.STATES, furnishing: C.FURNISHINGS, renovation: C.RENOVATIONS, condition: C.CONDITIONS,
  lot_position: C.LOT_POSITIONS, tenure: C.TENURES, bumi_status: C.BUMI_STATUSES, title_type: C.TITLE_TYPES, coa_status: C.COA_STATUSES, ad_permission: C.AD_PERMISSIONS, availability: C.AVAILABILITIES,
};
const pad = (n: number | string) => String(n).padStart(2, "0");
export function readDate(v: Cell): string | null {
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v.toISOString().slice(0, 10);
  const s = String(v).trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  const p = m ? [m[1], m[2], m[3]] : (m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b/.exec(s)) ? [m[3].length === 2 ? `20${m[3]}` : m[3], m[2], m[1]] : null; // day first, as in Malaysia
  if (!p) return null;
  const iso = `${p[0]}-${pad(p[1])}-${pad(p[2])}`;
  const d = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(iso) ? iso : null;
}

/** Reads one cell for one field. `null` means the value could not be understood. */
function readValue(key: string, v: Cell): Fields | null {
  const s = (v instanceof Date ? v.toISOString().slice(0, 10) : String(v)).trim();
  const one = (x: string | number | null | undefined): Fields | null => (x === null || x === undefined || x === "" ? null : { [key]: String(x) });
  if (MONEY.includes(key)) { const n = amount(v); return n !== null && (n > 0 || key === "maintenance_fee") ? one(n) : null; }
  if (key === "built_up_sqft" || key === "land_sqft") {
    const n = amount(v);
    if (n) return one(n);
    const f = parseListing(key === "land_sqft" ? `land ${s}` : `built up ${s}`).fields;
    return f[key] ? { [key]: f[key], ...(f.land_dimensions ? { land_dimensions: f.land_dimensions } : {}) } : null;
  }
  if (["bedrooms", "bathrooms", "parking", "storeys", "lease_expiry"].includes(key)) {
    const m = (key === "lease_expiry" ? /\b(19[5-9]\d|2[01]\d\d)\b/ : /^(\d{1,2}(?:\.5)?)(?!\d)/).exec(s);
    if (!m) return null;
    return key === "storeys" ? one(Number(m[1]) >= 1 ? m[1] : null) : one(Math.floor(Number(m[1])));
  }
  if (key === "postcode") return one(/^\d{4,5}$/.test(s) ? s.padStart(5, "0") : null);
  if (key === "posted_on") return one(readDate(v));
  if (key.endsWith("_url")) { const u = /^(t\.me|telegram\.me|www\.|maps\.|wa\.me|youtu)/i.test(s) ? `https://${s}` : s; return one(/^https?:\/\/\S+$/i.test(u) ? u : null); }
  if (key === "agent_phone") {
    const p = s.split(/[/,;&]|\bor\b|\batau\b/i)[0].replace(/\.0$/, "").trim();
    const d = p.replace(/\D/g, "");
    if (d.length < 8 || d.length > 15) return null;
    return one(/^1\d{8,9}$/.test(d) ? `0${d}` : p.slice(0, 30)); // Excel drops the leading 0
  }
  if (key === "negotiable" || key === "owner_direct") return one(YES.test(s) || /^nego|^direct|^owner/i.test(s) ? "Yes" : NO.test(s) || /^(fixed|agent|nett?)/i.test(s) ? "No" : null);
  if (key === "coa_status" || key === "ad_permission") {
    const yes = key === "coa_status" ? "COA Allowed" : "Allowed", no = key === "coa_status" ? "No COA" : "Not Allowed";
    if (YES.test(s)) return one(yes);
    if (NO.test(s)) return one(no);
  }
  if (key === "transaction_type") {
    const sale = /\b(sale|sell|jual|dijual|wts|subsale)\b/i.test(s), rent = /\b(rent|rental|sewa|disewa|let|wtr)\b/i.test(s);
    return one(sale && rent ? "For Sale / Rent" : sale ? "For Sale" : rent ? "For Rent" : null);
  }
  const options = CHOICES[key];
  if (options) {
    const exact = options.find((o) => norm(o) === norm(s));
    if (exact) return one(exact);
    if (key === "availability") return one(/^(sold|terjual)/i.test(s) ? "Sold" : /^(rented|disewa|tenanted)/i.test(s) ? "Rented" : /^(booked|reserved?|pending)/i.test(s) ? "Reserved" : /^(available|active|ada|masih ada|open)$/i.test(s) ? "Available" : null);
    const f = parseListing(s).fields;
    return f[key] ? { [key]: f[key], ...(key === "category" && f.storeys ? { storeys: f.storeys } : {}) } : null;
  }
  return one(s.slice(0, LIMIT[key] ?? 200));
}

// ---------------------------------------------------------------- rows to records
const GENERIC = /^(No price found|Property type not found|Area not found|State is not stated)/;

/** Fills blanks from the full text, applies the defaults, and decides whether the row can be saved. */
function finish(row: number, fields: Fields, review: string[], d: Defaults, text?: { fields: Fields; review: string[] }): Draft {
  if (text) {
    for (const [k, v] of Object.entries(text.fields)) if (!fields[k]) fields[k] = v;
    review.push(...text.review.filter((r) => !GENERIC.test(r)));
  }
  if (!fields.title) { const t = fields.project_name ?? [fields.category, fields.area].filter(Boolean).join(", "); if (t) fields.title = t; }
  if (fields.title && !fields.state && fields.area) { const st = parseListing(fields.area).fields.state; if (st) fields.state = st; }
  if (!fields.transaction_type) {
    const sale = Number(fields.asking_price) >= 20_000, rent = Boolean(fields.rental_price);
    const t = sale && rent ? "For Sale / Rent" : sale ? "For Sale" : rent ? "For Rent" : d.transaction_type;
    if (t) fields.transaction_type = t;
  }
  // One price column is often used for both sale and rent
  if (fields.transaction_type === "For Rent" && !fields.rental_price && fields.asking_price && Number(fields.asking_price) < 100_000) { fields.rental_price = fields.asking_price; delete fields.asking_price; }
  if (!fields.source_channel && d.source_channel) fields.source_channel = d.source_channel;
  if (!fields.posted_on && d.posted_on) fields.posted_on = d.posted_on;
  if (!fields.asking_price && !fields.rental_price) review.push("No price.");
  if (!fields.area && !fields.city && !fields.full_address) review.push("No location.");
  if (!fields.category) review.push("No property type.");
  const error = !fields.title || fields.title.length < 3 ? "No property name" : !fields.transaction_type ? "Does not say sale or rent" : undefined;
  return { row, fields, review: [...new Set(review)], error };
}

// Changing one column re-reads every row, so texts already read are kept
const texts = new Map<string, ReturnType<typeof parseListing>>();
function readText(t: string) {
  let r = texts.get(t);
  if (!r) { if (texts.size > MAX_ROWS) texts.clear(); r = parseListing(t); texts.set(t, r); }
  return r;
}

export function draftsFromSheet(sheet: Sheet, mapping: string[], d: Defaults = {}): Draft[] {
  return withKeys(sheet.rows.slice(0, MAX_ROWS).map((cells, i) => {
    const fields: Fields = {}, review: string[] = [];
    mapping.forEach((key, c) => {
      const v = cells[c];
      if (!key || v === null || v === undefined || EMPTY.test(String(v).trim())) return;
      const got = readValue(key, v);
      if (!got) review.push(`${LABEL[key]} not understood: "${String(v).slice(0, 60)}".`);
      else for (const [k, x] of Object.entries(got)) if (!fields[k] || k === key) fields[k] = x;
    });
    return finish(i + 1, fields, review, d, fields.description ? readText(fields.description) : undefined);
  }));
}

/** Splits pasted messages: Telegram Desktop headers, lines of dashes, two blank lines, or numbered properties. */
export function splitListings(raw: string): { text: string; posted_on?: string; from?: string; part?: boolean }[] {
  const text = raw.replace(/\r\n?/g, "\n").trim();
  const head = /^(.{1,100}), \[(\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}|\d{4}-\d{1,2}-\d{1,2})[ ,]+\d{1,2}[:.]\d{2}[^\]]*\][ \t]*$/;
  const blocks: { text: string; posted_on?: string; from?: string }[] = [];
  let now: { lines: string[]; posted_on?: string; from?: string } = { lines: [] };
  const push = () => { if (now.lines.join("").trim()) blocks.push({ text: now.lines.join("\n").trim(), posted_on: now.posted_on, from: now.from }); };
  for (const line of text.split("\n")) {
    const m = head.exec(line);
    if (m) { push(); now = { lines: [], from: m[1].trim(), posted_on: readDate(m[2]) ?? undefined }; }
    else if (/^\s*[-=_*~•━─]{4,}\s*$/.test(line)) { push(); now = { lines: [], from: now.from, posted_on: now.posted_on }; }
    else now.lines.push(line);
  }
  push();
  const loose = blocks.flatMap((b) => b.text.split(/\n[ \t]*\n[ \t]*\n+/).filter((t) => t.trim()).map((t) => ({ ...b, text: t.trim() })));
  return loose.flatMap((b) => {
    const parts = b.text.split(/\n(?=\s*(?:\d{1,2}[.)]|unit \d+\b)\s*\S)/i);
    const numbered = /^\s*(?:\d{1,2}[.)]|unit \d+\b)\s*\S/i;
    const intro = numbered.test(parts[0]) ? "" : parts.shift()!;
    // Only a list where every entry has its own price is a list of properties
    if (parts.length < 2 || !parts.every((p) => /\brm\s*\d|\d\s*(k|juta|mil(lion)?)\b/i.test(p))) return [b];
    return parts.map((p) => ({ ...b, text: `${p.replace(numbered, (x) => x.replace(/^\s*(\d{1,2}[.)]|unit \d+)\s*/i, "")).trim()}${intro ? `\n${intro.trim()}` : ""}`, part: true }));
  });
}

export function draftsFromText(raw: string, d: Defaults = {}): Draft[] {
  const whole = parseListing(raw.slice(0, 8000)).fields;
  return withKeys(splitListings(raw).slice(0, MAX_ROWS).map((b, i) => {
    const r = parseListing(b.text);
    const fields: Fields = { ...r.fields };
    if (b.part) for (const k of ["agent_phone", "agent_name", "agent_ren"]) if (!fields[k] && whole[k]) fields[k] = whole[k];
    if (b.posted_on) fields.posted_on = b.posted_on;
    if (b.from && !d.source_channel) fields.source_channel = b.from.slice(0, 160);
    return finish(i + 1, fields, [...(b.part ? ["Split from a message with several properties."] : []), ...r.review.filter((x) => !GENERIC.test(x))], d);
  }));
}

/** One Telegram message is one property, unless it clearly lists several that each have a price and a place or type. */
export function draftsFromMessage(raw: string, d: Defaults = {}): Draft[] {
  const parts = draftsFromText(raw, d);
  if (parts.length === 1) return parts;
  const priced = parts.filter(({ fields: f }) => (f.asking_price || f.rental_price) && (f.category || f.area || f.project_name));
  if (priced.length > 1) return priced;
  const r = parseListing(raw.slice(0, 8000));
  return withKeys([finish(1, { ...r.fields }, r.review.filter((x) => !GENERIC.test(x)), d)]);
}

/** 53-bit string hash: enough to tell one person's listings apart. */
export function hash(s: string) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

/**
 * The key that recognises a listing next time. A message link or reference number identifies it even
 * when the price changes. Without one, only a row that is the same in every detail is a repeat:
 * two similar units in one condominium are never merged.
 */
function withKeys(drafts: Draft[]): Draft[] {
  const count = new Map<string, number>();
  const id = (f: Fields) => (f.source_url ? `u:${f.source_url.toLowerCase().replace(/[?#].*$/, "").replace(/\/$/, "")}` : f.ref ? `r:${(f.source_channel ?? "").toLowerCase()}|${f.ref.toLowerCase()}` : "");
  for (const { fields } of drafts) { const k = id(fields); if (k) count.set(k, (count.get(k) ?? 0) + 1); }
  for (const { fields } of drafts) {
    const k = id(fields);
    const same = { ...fields };
    delete same.posted_on; // the same advertisement is often posted again on another day
    fields.source_key = k && count.get(k) === 1 ? k.slice(0, 600) : `h:${hash(Object.keys(same).sort().map((x) => `${x}=${norm(same[x])}`).join("\n"))}`;
    delete fields.ref;
  }
  return drafts;
}

export const TEMPLATE = ["Property name", "Property type", "Sale or rent", "Asking price", "Rental per month", "Project name", "Area", "State", "Built-up size", "Land size", "Bedrooms", "Bathrooms", "Car parks",
  "Furnishing", "Tenure", "Bumi status", "Lot position", "Agent name", "Agent phone", "Agent REN", "Agency", "Co-agency", "Advertising permission", "Telegram channel or source", "Original message link", "Date posted", "Full listing text"];
