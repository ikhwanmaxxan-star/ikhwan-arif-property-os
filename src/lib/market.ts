// Reads completed sales (NAPIC) and portal asking prices from a file. Fixed rules only; a row that is not clear is left out and named.
import { STATES } from "./constants.ts";
import { amount, EMPTY, hash, norm, readDate, type Cell, type Sheet } from "./import.ts";
import { AREAS, parseListing } from "./listing-text.ts";

export type MarketSource = "Transaction" | "Asking";
export type SizeUnit = "sqft" | "sqm";
export type MarketRow = {
  source: MarketSource; source_name: string; source_url: string | null; source_key: string; category: string; storeys: number | null; scheme: string | null; road: string | null; area: string | null; district: string | null;
  state: string; tenure: string | null; land_sqft: number | null; built_up_sqft: number | null; floor_level: string | null; price: number; dated: string;
};
export type MarketDraft = { row: number; data?: MarketRow; error?: string };
export const RADAR_STATES = ["Kuala Lumpur", "Selangor", "Negeri Sembilan"] as const;
/** NAPIC's file for the whole of Selangor is too slow to wait for, so it is asked for by district. */
export const NAPIC_PARTS: { state: (typeof RADAR_STATES)[number]; district?: string }[] = [
  { state: "Kuala Lumpur" }, ...["Petaling", "Hulu Langat", "Klang", "Gombak", "Sepang", "Kuala Langat", "Hulu Selangor", "Kuala Selangor", "Sabak Bernam"].map((district) => ({ state: "Selangor" as const, district })), { state: "Negeri Sembilan" },
];
export const MARKET_GROUPS = ["Condo / apartment", "Flat", "Single storey terrace", "Double storey terrace", "Triple storey terrace", "Townhouse", "Semi-Detached", "Bungalow", "Residential Land", "Shop", "Office", "Commercial Land", "Factory / warehouse", "Industrial Land"];

export const MARKET_FIELDS: { key: string; label: string; also: string }[] = [
  { key: "category", label: "Property type", also: "type|category|jenis harta|jenis hartanah|jenis harta tanah|property category" },
  { key: "price", label: "Price", also: "transaction price|transaction price rm|transacted price|transacted price rm|price rm|asking price|asking price rm|selling price|harga|harga transaksi|harga transaksi rm|harga pindahmilik|harga rm" },
  { key: "dated", label: "Date", also: "month year of transaction date|transaction date|date of transaction|month year|listed date|date listed|date posted|tarikh|tarikh transaksi|bulan tahun tarikh transaksi" },
  { key: "scheme", label: "Project or scheme", also: "scheme name area|scheme name|scheme|project|project name|building|taman|nama skim|nama skim kawasan|nama projek|skim" },
  { key: "road", label: "Road", also: "road name|street|street name|jalan|nama jalan|address|alamat" },
  { key: "area", label: "Area", also: "location|lokasi|kawasan" }, { key: "mukim", label: "Mukim", also: "bandar mukim|town mukim" },
  { key: "district", label: "District", also: "daerah" }, { key: "state", label: "State", also: "negeri" }, { key: "tenure", label: "Tenure", also: "pegangan|jenis pegangan" },
  { key: "land", label: "Land or parcel size", also: "land parcel area|land parcel area m2|land parcel area sq m|land area|land area sqft|land size|land size sqft|lot size|parcel area|luas tanah|luas lot|luas tanah petak" },
  { key: "land_unit", label: "Land size unit", also: "land unit|unit tanah" },
  { key: "floor", label: "Built-up size", also: "main floor area|main floor area m2|main floor area sq m|built up|built up sqft|built up size sqft|floor area|size sqft|sqft|luas lantai|luas lantai utama|keluasan binaan" },
  { key: "floor_unit", label: "Built-up size unit", also: "floor unit|unit lantai" },
  { key: "level", label: "Floor level", also: "unit level|level|floor|tingkat|aras" }, { key: "url", label: "Link", also: "url|listing url|listing link|pautan" },
];

/** Columns headed only "Unit" belong to the size column on their left. */
export function mapUnits(headers: string[], mapping: string[]) {
  return mapping.map((k, i) => (k ? k : /^(unit|units|uom)$/.test(norm(headers[i])) && ["land", "floor"].includes(mapping[i - 1]) && !mapping.includes(`${mapping[i - 1]}_unit`) ? `${mapping[i - 1]}_unit` : ""));
}

const unitOf = (s: string): SizeUnit | "acre" | "hectare" | null => {
  const t = s.toLowerCase().replace(/²/g, "2");
  return /sq\.? ?f|sqft|\bft2?\b|kaki|\bsf\b/.test(t) ? "sqft" : /sq\.? ?m|sqm|\bm ?2\b|meter|metre|\bmp\b/.test(t) ? "sqm" : /\b(ha|hectares?|hektar)\b/.test(t) ? "hectare" : /\b(acres?|ekar)\b/.test(t) ? "acre" : null;
};
const TO_SQFT = { sqft: 1, sqm: 10.7639, hectare: 107_639, acre: 43_560 };
/** True when a size column does not say which unit it is in, so the person has to. */
export function needsUnit(sheet: Sheet, mapping: string[]) {
  return ["land", "floor"].some((k) => {
    const c = mapping.indexOf(k), u = mapping.indexOf(`${k}_unit`);
    if (c < 0 || unitOf(sheet.headers[c])) return false;
    return sheet.rows.some((r) => !EMPTY.test(String(r[c] ?? "").trim()) && !unitOf(String(r[c])) && !(u >= 0 && unitOf(String(r[u] ?? ""))));
  });
}

/** NAPIC and everyday names for a type. Types that cannot be compared fairly give null. */
export function marketType(raw: string): { category: string; storeys: number | null } | null {
  const s = raw.toLowerCase().replace(/½|\b1\/2\b/g, " ").replace(/\s+/g, " ");
  const n = /\b(single|1)\b/.test(s) ? 1 : /\b(double|2)\b/.test(s) ? 2 : /\b(triple|[3-9])\b/.test(s) ? 3 : null;
  const as = (category: string, storeys: number | null = n) => ({ category, storeys });
  if (/cluster|low[- ]cost house|agricultur|pertanian|hotel|petrol|stratified|complex/.test(s)) return null;
  if (/\b(land|plot|tanah)\b/.test(s)) return /industr|perindustrian/.test(s) ? as("Industrial Land", null) : /commerc|komersial|perdagangan/.test(s) ? as("Commercial Land", null) : /resid|kediaman|vacant|bungalow|detached/.test(s) ? as("Residential Land", null) : null;
  if (/factory|kilang/.test(s)) return as("Factory"); if (/warehouse|gudang/.test(s)) return as("Warehouse"); if (/industr/.test(s)) return as("Industrial Property");
  if (/office|pejabat|soho|sovo|sofo/.test(s) && !/shop/.test(s)) return as("Office", null);
  if (/shop|kedai|retail/.test(s)) return as("Shoplot");
  if (/town ?house/.test(s)) return as("Townhouse"); if (/semi[- ]?d|berkembar/.test(s)) return as("Semi-Detached");
  if (/terrace|teres|link house/.test(s)) return n ? as(["Single Storey Terrace", "Double Storey Terrace", "Triple Storey Terrace"][n - 1]) : null;
  if (/detached|bungalow|banglo|sesebuah/.test(s)) return as("Bungalow");
  if (/service|servis/.test(s)) return as("Serviced Residence", null); if (/condo|kondo/.test(s)) return as("Condominium", null); if (/apartment|pangsapuri/.test(s)) return as("Apartment", null);
  if (/flat|rumah pangsa/.test(s)) return as("Flat", null); if (/studio/.test(s)) return as("Studio", null);
  return null;
}

const DISTRICTS: Record<string, string[]> = {
  Selangor: ["petaling", "gombak", "klang", "hulu langat", "ulu langat", "kuala langat", "kuala selangor", "sabak bernam", "sepang", "hulu selangor", "ulu selangor"],
  "Negeri Sembilan": ["seremban", "port dickson", "tampin", "rembau", "kuala pilah", "jempol", "jelebu"], "Kuala Lumpur": ["kuala lumpur"],
};
const MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" "), MALAY: Record<string, string> = { mac: "mar", mei: "may", ogo: "aug", okt: "oct", dis: "dec", jula: "jul" };
/** A full date, or a month and year (taken as the first of the month). */
export function readMonth(v: Cell): string | null {
  const day = readDate(v);
  if (day || v instanceof Date) return day;
  const s = String(v ?? "").toLowerCase().trim();
  let y: string | undefined, m = 0, d = 1;
  let x = /^(?:(\d{1,2})[ -])?([a-z]{3,9})[ ,.\-/']*(\d{4}|\d{2})$/.exec(s);
  if (x) { const w = x[2].slice(0, 3); m = MONTHS.indexOf(MALAY[w] ?? w) + 1; y = x[3]; d = Number(x[1] ?? 1); }
  else if ((x = /^(\d{1,2})[/-](\d{4})$/.exec(s))) { m = +x[1]; y = x[2]; } else if ((x = /^(\d{4})[/-](\d{1,2})$/.exec(s))) { m = +x[2]; y = x[1]; }
  return y && m >= 1 && m <= 12 && d >= 1 && d <= 31 ? readDate(`${y.length === 2 ? `20${y}` : y}-${m}-${d}`) : null;
}

const areaIn = (t: string) => { const a = parseListing(t).fields.area; return a && a in AREAS ? a : null; };
export const today = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);

export function marketRows(sheet: Sheet, mapping: string[], d: { source: MarketSource; source_name: string; unit?: SizeUnit; state?: string; dated?: string }): MarketDraft[] {
  const seen = new Map<string, number>(), now = today();
  return sheet.rows.map((cells, i): MarketDraft => {
    const row = i + 1, bad = (error: string) => ({ row, error });
    const cell = (k: string): Cell => { const c = mapping.indexOf(k), v = c < 0 ? null : cells[c]; return v == null || EMPTY.test(String(v).trim()) ? null : v; };
    const text = (k: string, max: number) => { const v = cell(k); return v == null ? null : String(v).replace(/\s+/g, " ").trim().slice(0, max) || null; };
    const raw = text("category", 100), type = raw ? marketType(raw) : null;
    if (!raw) return bad("No property type");
    if (!type) return bad(`Type not compared: ${raw}`);
    const price = cell("price") == null ? null : amount(cell("price"));
    if (!price || price < 10_000 || price > 1e9) return bad("No usable price");
    const rawDate = cell("dated"), dated = rawDate == null ? d.dated ?? null : readMonth(rawDate);
    if (!dated) return bad(rawDate == null ? "No date" : `Date not understood: ${String(rawDate).slice(0, 40)}`);
    if (dated > now || dated < "1990-01-01") return bad("The date is outside a sensible range");
    const scheme = text("scheme", 200), road = text("road", 200), district = text("district", 120), mukim = text("mukim", 120), given = text("state", 60);
    const own = text("area", 120);
    // Mukim Damansara reaches from Subang to Shah Alam, so it does not name an area
    const area = (own && (areaIn(own) ?? own)) ?? areaIn([scheme, road].filter(Boolean).join(", ")) ?? (mukim && !/^damansara$/i.test(mukim) ? areaIn(mukim) : null);
    const state = (given ? STATES.find((x) => norm(x) === norm(given.replace(/^w\.?p\.?|wilayah persekutuan/i, ""))) ?? (/^(kl|k\.l\.?)$/i.test(given) ? "Kuala Lumpur" : null)
      : Object.keys(DISTRICTS).find((s) => DISTRICTS[s].includes(norm(district ?? ""))) ?? (area ? AREAS[area] : null) ?? d.state) || null;
    if (!state) return bad("State not known");
    if (!(RADAR_STATES as readonly string[]).includes(state)) return bad(`Outside your three states: ${state}`);
    const size = (k: "land" | "floor") => {
      const v = cell(k), n = v == null ? null : amount(typeof v === "string" ? v.replace(/[a-z².]+\s*\d?$/i, "") : v);
      const unit = unitOf(String(v ?? "")) ?? unitOf(String(cell(`${k}_unit`) ?? "")) ?? unitOf(sheet.headers[mapping.indexOf(k)] ?? "") ?? d.unit;
      return n && n > 0 && unit ? Math.round(n * TO_SQFT[unit] * 100) / 100 : null;
    };
    let land = size("land"), built = size("floor");
    // For flats and offices "Land/Parcel Area" is the unit's own floor area
    if (["Condominium", "Apartment", "Serviced Residence", "Flat", "Studio", "Office"].includes(type.category)) { built ??= land; land = null; }
    const url = text("url", 600), ten = (text("tenure", 40) ?? "").toLowerCase();
    const data = {
      source: d.source, source_name: d.source_name, source_url: url && /^https?:\/\/\S+$/i.test(url) ? url : null, category: type.category, storeys: type.storeys, scheme, road, area, district, state,
      tenure: /free|bebas|selama/.test(ten) ? "Freehold" : /lease|pajak/.test(ten) ? "Leasehold" : null, land_sqft: land, built_up_sqft: built, floor_level: text("level", 30), price, dated,
    };
    // Two units can sell for the same price in the same month, so identical rows in one file are counted rather than dropped
    const same = data.source_url && d.source === "Asking" ? `u:${data.source_url.toLowerCase()}|${price}` : `h:${hash(JSON.stringify([scheme, road, district, mukim, type, land, built, data.floor_level, price, dated, d.source === "Asking" ? d.source_name : ""]))}`;
    const n = (seen.get(same) ?? 0) + 1; seen.set(same, n);
    return { row, data: { ...data, source_key: same.length > 80 ? `x:${hash(same)}:${n}` : `${same}:${n}` } };
  });
}
