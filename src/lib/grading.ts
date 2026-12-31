// Grades an advertisement against completed sales and against what others ask for the same kind of home.
// Fixed rules only. A figure that is not known stays unknown, and asking prices never stand in for sales.
import { hash } from "./import.ts";
import { AREAS } from "./listing-text.ts";
import type { AdFacts, Hit } from "./telegram-live.ts";

export type Rules = {
  aSale: number; aAsk: number; bSale: number; bAsk: number; salesMedium: number; salesHigh: number; adsMedium: number; adsHigh: number;
  size: number; days: number; drop: number; radarMin: number; radarMax: number;
};
export const RULES: Rules = { aSale: 15, aAsk: 10, bSale: 5, bAsk: 3, salesMedium: 3, salesHigh: 5, adsMedium: 5, adsHigh: 10, size: 15, days: 90, drop: 5, radarMin: 15, radarMax: 1_450_000 };
export const RULE_FIELDS: { key: keyof Rules; group: string; label: string; unit: "%" | "days" | "RM" | ""; min: number; max: number; whole?: boolean }[] = [
  { key: "aSale", group: "Grade A", label: "Below transaction value, at least", unit: "%", min: 0, max: 90 }, { key: "aAsk", group: "Grade A", label: "Below median advertised price, at least", unit: "%", min: 0, max: 90 },
  { key: "bSale", group: "Grade B", label: "Below transaction value, at least", unit: "%", min: 0, max: 90 }, { key: "bAsk", group: "Grade B", label: "Below median advertised price, at least", unit: "%", min: 0, max: 90 },
  { key: "salesMedium", group: "Medium confidence", label: "Completed sales, at least", unit: "", min: 1, max: 50, whole: true }, { key: "adsMedium", group: "Medium confidence", label: "Competing ads, at least", unit: "", min: 1, max: 50, whole: true },
  { key: "salesHigh", group: "High confidence", label: "Completed sales, at least", unit: "", min: 1, max: 50, whole: true }, { key: "adsHigh", group: "High confidence", label: "Competing ads, at least", unit: "", min: 1, max: 50, whole: true },
  { key: "size", group: "Matching", label: "Size may differ by", unit: "%", min: 1, max: 50 }, { key: "days", group: "Matching", label: "Use ads from the last", unit: "days", min: 7, max: 365, whole: true },
  { key: "radarMin", group: "BMV Radar and alerts", label: "Below transaction value, at least", unit: "%", min: 0, max: 90 }, { key: "radarMax", group: "BMV Radar and alerts", label: "Highest price", unit: "RM", min: 10_000, max: 1e9 },
  { key: "drop", group: "BMV Radar and alerts", label: "Tell me when a price falls by", unit: "%", min: 1, max: 90 },
];
export function readRules(saved: unknown): Rules {
  const s = (saved ?? {}) as Record<string, unknown>;
  const r = Object.fromEntries(RULE_FIELDS.map((f) => { const v = s[f.key]; return [f.key, typeof v === "number" && v >= f.min && v <= f.max ? v : RULES[f.key]]; })) as Rules;
  return rulesProblem(r) ? RULES : r;
}
/** Grade A must be at least as hard to reach as Grade B, and High confidence as Medium. */
export const rulesProblem = (r: Rules): keyof Rules | null => (r.aSale < r.bSale ? "aSale" : r.aAsk < r.bAsk ? "aAsk" : r.salesHigh < r.salesMedium ? "salesHigh" : r.adsHigh < r.adsMedium ? "adsHigh" : null);

export type Letter = "A" | "B" | "C" | "U";
export type Confidence = "High" | "Medium" | "Low";
/** One completed sale, or one asking price from a file, as the database gives it. */
export type Comparable = { scheme: string | null; road: string | null; category: string | null; tenure: string | null; land_sqft: number | null; built_up_sqft: number | null; price: number; dated: string; source_name: string; source_url: string | null; adjusted: number; scope: "Project" | "Area"; basis: "Built-up" | "Land" | "None"; project: string | null };
export type Market = { sales: Comparable[]; asks: Comparable[] };
export type Ad = { source: string; name: string; size: number | null; price: number; psf: number | null; dated: string; url: string | null };
export type Sale = { dated: string; name: string; size: number | null; price: number; psf: number | null; source: string; url: string | null };
export type Stats = { n: number; average: number; median: number; low: number; high: number; psf: number | null };
export type Analysis = {
  grade: Letter; confidence: Confidence; labels: string[]; missing: string[]; basis: "Built-up" | "Land" | "None"; psf: number | null;
  sale: (Stats & { value: number; latest: string; months: 12 | 24; scope: "Project" | "Area"; discount: number; gap: number; flagged: number; spread: number; trend: number | null }) | null;
  ask: (Stats & { discount: number; rank: number; scope: "Project" | "Area"; flagged: number; repeats: number; sources: { name: string; n: number; average: number; median: number }[] }) | null;
  /** Fewer than needed for a grade, shown so the person knows what was found. */
  found: { sales: number; ads: number }; cheapest: boolean;
  checks: [string, string][]; sales: Sale[]; ads: Ad[];
};

const DAY = 864e5, near = (a: number, b: number, tol: number) => a >= b * (1 - tol) - 1e-9 && a <= b * (1 + tol) + 1e-9;
export const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
export const quarter = (v: number[], q: number) => { const s = [...v].sort((a, b) => a - b), at = (s.length - 1) * q, lo = Math.floor(at); return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (at - lo); };
/** How far a price is below a value, in percent and never rounded. */
export const below = (value: number, price: number) => ((value - price) * 100) / value;

/** Splits off prices that cannot be of the same kind of home: a share, a typing mistake, a transfer in the family. */
export function outliers<T>(rows: T[], of: (r: T) => number): { kept: T[]; flagged: T[] } {
  if (rows.length < 3) return { kept: rows, flagged: [] };
  const v = rows.map(of), mid = median(v);
  let lo = mid * 0.5, hi = mid * 2;
  if (rows.length >= 5) { const a = quarter(v, 0.25), b = quarter(v, 0.75), w = Math.max((b - a) * 1.5, mid * 0.15); lo = Math.max(lo, a - w); hi = Math.min(hi, b + w); }
  const kept = rows.filter((r) => of(r) >= lo && of(r) <= hi);
  return { kept, flagged: rows.filter((r) => !kept.includes(r)) };
}

/** The same groups the database compares within. Agents call one block a flat, an apartment and a condo. */
export function groupOf(category: string | null, storeys: number | null): string | null {
  const c = category ?? "";
  if (/^(Condominium|Apartment|Serviced Residence|Studio|Flat)$/.test(c)) return "High-rise";
  const t = /^(Single|Double|Triple) Storey Terrace$/.exec(c)?.[1] ?? (c === "Terrace House" && storeys ? (storeys < 2 ? "Single" : storeys < 3 ? "Double" : "Triple") : null);
  if (t) return `${t} storey terrace`;
  if (/^(Townhouse|Semi-Detached|Bungalow|Office|Residential Land|Commercial Land|Industrial Land)$/.test(c)) return c;
  return c === "Shoplot" ? "Shop" : /^(Factory|Warehouse|Industrial Property)$/.test(c) ? "Factory / warehouse" : null;
}
const basisOf = (g: string | null, land: number | null) => (g && !["High-rise", "Office", "Townhouse"].includes(g) && ((land ?? 0) >= 200 || g.endsWith(" Land")) ? "Land" : "Built-up");

/** One spelling for a name: "Tmn Sri Muda" and "TAMAN SERI MUDA". Mirrors place_key and place_names in the database. */
const words = (s: string | null) => (s ?? "").normalize("NFKC").toLowerCase().replace(/\btmn\b/g, "taman").replace(/\bsri\b/g, "seri").replace(/\bbdr\b/g, "bandar").replace(/\bbkt\b/g, "bukit").replace(/\b(?:section|seksen|sek)\b/g, "seksyen").replace(/[^a-z0-9]+/g, " ").trim();
const squeeze = (s: string) => s.replace(/ /g, "").replace(/([a-z])\1+/g, "$1").replace(/^taman(?=.{4})/, "");
const TALK = new RegExp(`\\b(?:${"condo|condos|condominium|condominiums|kondominium|kondo|apartment|apartments|apartmen|apt|pangsapuri|service|serviced|servis|residence|residences|residency|residensi|flat|flats|studio|soho|unit|units|for|sale|sell|selling|wts|untuk|di|jual|dijual|jualan|hot|deal|deals|below|under|market|value|bmv|cheap|cheapest|murah|termurah|urgent|freehold|leasehold|fully|partly|partially|basic|furnished|renovated|reno|corner|end|intermediate|inter|lot|low|high|floor|level|tingkat|bumi|bumiputera|non|open|new|good|condition|nice|view|full|loan|bilik|room|rooms|bed|beds|bedroom|bedrooms|bath|bathroom|bathrooms|air|parking|sqft|sf|rm|in|at|near|dekat|with|and|dan|the|a|brand|ready|move|vacant|tenanted|single|double|triple|storey|storeys|sty|tingkat|terrace|teres|terraced|link|house|rumah|town|townhouse|semi|semid|d|detached|bungalow|banglo|shop|shoplot|office|factory|kilang|warehouse|land|tanah|landed|subsale|sub|gated|guarded|big|spacious|extended|walk|up|lift|only|just|now|sahaja|kawasan|area|setengah|half|nego|negotiable|direct|owner|limited|rare|best|super|value|buy|price|harga|booking|ready|k|turun|reduced|reduce|revised|available|listing|cost|kos|rendah|strata|title|kl|dah|lawa"})\\b`, "g");
/** Parts of a postal address: "Tower B", "Jalan Contoh". They are not a development. */
const ADDRESS = /^(?:jalan|jln|lorong|persiaran|lebuh)\b|^(?:block|blok|tower|menara|wing|seksyen|phase|fasa|no|unit|taman|bandar|bandar baru|kampung|wilayah persekutuan)(?: [a-z])?$/;
const TOWNS = new Set(Object.keys(AREAS).map((x) => squeeze(words(x))));
/** Agents write "Ampang, KL" and "Ampang, Selangor" for the same place. */
const BORDER = new Set(["ampang", "cheras", "damansara"]), HERE = new Set(["Kuala Lumpur", "Selangor"]);
const sameState = (a: AdFacts, b: AdFacts) => a.state === b.state || (HERE.has(a.state) && HERE.has(b.state) && BORDER.has(words(a.area)) && words(a.area) === words(b.area));
/** The development an ad names, in words: as labelled, or its heading without the area, the type and sales talk. Empty when nothing certain is left. */
export function spokenName(h: Pick<Hit, "ask" | "title">): string {
  const a = h.ask, bare = (t: string) => t.replace(TALK, " ").replace(/\b\d\S*/g, " ").replace(/\s+/g, " ").trim();
  if (a?.project_name) return bare(words(a.project_name));
  const places = [a?.area, a?.city, a?.state].map((x) => words(x ?? null)).filter(Boolean);
  for (const part of h.title.split(/\s[-–|@]\s|[,(|@)]/)) {
    // "Menara Contoh Taman Setiawangsa" is Menara Contoh, in Taman Setiawangsa
    const k = bare(places.reduce((t, p) => t.replace(` ${p} `, "  ").replace(/ taman {2}/, "  "), ` ${words(part)} `));
    if (squeeze(k).length >= 5 && !ADDRESS.test(k) && !TOWNS.has(squeeze(k))) return k;
  }
  // The flats of Wangsa Maju have no other name than their section, and NAPIC records them by it
  const section = /\bwangsa maju\b/.test(words(h.title)) && /\bseksyen (\d{1,2})\b/.exec(words(h.title));
  if (section && a && groupOf(a.category, a.storeys) === "High-rise") return `bandar baru wangsa maju seksyen ${section[1]}`;
  return "";
}
export const nameOf = (h: Pick<Hit, "ask" | "title">) => squeeze(spokenName(h));
/** Names that continue into another development: "Taman Melati" is not "Taman Melati Utama". */
const LONGER = /^(?:utama|indah|permai|jaya|perdana|baru|heights?|villas?|emas|murni|ria|damai|impian|aman|selatan|utara|timur|barat|tengah|[ivx]+|[2-9]|[b-e])$/;
/** True when an ad is about the development `key`. */
export function inProject(h: Pick<Hit, "ask" | "title">, key: string): boolean {
  if (!key) return false;
  if (nameOf(h) === key) return true;
  if (key.length < 10) return false;
  const w = words(`${h.ask?.project_name ?? ""} ${h.title}`).split(" ");
  for (let i = 0; i < w.length; i++) for (let j = i + 1; j <= Math.min(w.length, i + 6); j++) if (squeeze(w.slice(i, j).join(" ")) === key) return !LONGER.test(w[j] ?? "");
  return false;
}

/** Sold subsale homes only compare with subsale homes: no rent, auction reserve, developer price or starting price. */
const usable = (h: Hit) => Boolean(h.ask && h.kind === "Subsale" && !h.more.teaser && h.ask.asking_price >= 30_000);
const agree = <T,>(a: T | null, b: T | null) => a === null || b === null || a === b;
/** The same home, advertised again: by another agent, or on another site. */
const sameHome = (a: Hit, b: Hit) => a.price === b.price && agree(a.more.size, b.more.size) && agree(a.more.land, b.more.land) && agree(a.more.bedrooms, b.more.bedrooms) && agree(a.more.floor, b.more.floor) && agree(a.more.lot, b.more.lot);

/** One name for an ad and its later copies. The price is left out, so a lower price is seen as the same home. */
const lineOf = (h: Hit) => hash([h.more.seller || h.channel, h.more.wording, h.more.size, h.more.land, h.more.bedrooms, h.more.floor].join("|"));
export type Unit = { key: string; hit: Hit; earlier: { dated: string; price: number }[] };
export const dayOf = (s: number) => new Date(s * 1000 + 8 * 3600e3).toISOString().slice(0, 10);
/** Follows each ad through its reposts. Two prices on the same day are two homes with one advertisement text. */
export function unitsOf(hits: Hit[]): Map<string, Unit> {
  const lines = new Map<string, Hit[]>(), out = new Map<string, Unit>();
  for (const h of hits) if (h.price !== null && !h.rent) lines.set(lineOf(h), [...(lines.get(lineOf(h)) ?? []), h]);
  for (const [line, all] of lines) {
    const posts = all.sort((a, b) => b.date - a.date);
    const clash = posts.some((a, i) => posts.some((b, j) => j > i && a.price !== b.price && Math.abs(a.date - b.date) < 86400));
    if (clash) { for (const h of posts) out.set(h.key, { key: `${line}-${h.price}`, hit: posts.find((p) => p.price === h.price)!, earlier: [] }); continue; }
    const earlier = posts.slice(1).map((h) => ({ dated: dayOf(h.date), price: h.price! })).reverse();
    const unit = { key: line, hit: posts[0], earlier };
    for (const h of posts) out.set(h.key, unit);
  }
  return out;
}

const sizeOf = (h: Hit, basis: string) => (basis === "Land" ? h.more.land : h.more.size);
const psfOf = (price: number, size: number | null) => (size ? price / size : null);
const stats = (prices: number[], psf: (number | null)[]): Stats => { const p = psf.filter((x) => x !== null); return { n: prices.length, average: mean(prices), median: median(prices), low: Math.min(...prices), high: Math.max(...prices), psf: p.length ? mean(p) : null }; };

export function gradeOf(sale: number | null, ask: number | null, confidence: Confidence, r: Rules): Letter {
  if (sale === null || ask === null || confidence === "Low") return "U";
  const at = (x: number, min: number) => x >= min - 1e-9;
  return at(sale, r.aSale) && at(ask, r.aAsk) ? "A" : at(sale, r.bSale) && at(ask, r.bAsk) ? "B" : "C";
}
const LABELS = { A: ["High priority", "Below market value", "Potential investment"], B: ["Competitive price", "Worth marketing", "Negotiation opportunity"] };

/** Compares one ad with the market. `pool` holds every Telegram ad that was read, the ad itself included. */
export function analyse(h: Hit, market: Market, pool: Hit[], units: Map<string, Unit>, r: Rules = RULES, now = Date.now()): Analysis {
  const a = h.ask, g = a && groupOf(a.category, a.storeys), missing: string[] = [], tol = r.size / 100, price = h.price ?? 0;
  const basis = market.sales[0]?.basis ?? market.asks[0]?.basis ?? (g ? basisOf(g, a!.land_sqft) : "Built-up"), size = basis === "None" ? null : sizeOf(h, basis);
  const empty: Analysis = { grade: "U", confidence: "Low", labels: ["Insufficient data"], missing, basis, psf: psfOf(price, h.more.size ?? h.more.land), sale: null, ask: null, found: { sales: 0, ads: 0 }, cheapest: false, checks: [], sales: [], ads: [] };
  if (!a) { missing.push(h.price === null ? "The price is not stated" : "The state is not known"); return empty; }

  // Completed sales: the last 12 months, or 24 when those are too few
  const since = (days: number) => new Date(now + 8 * 3600e3 - days * DAY).toISOString().slice(0, 10), year = since(366);
  const lately = market.sales.filter((s) => s.dated >= year), months = lately.length >= r.salesHigh ? 12 : 24;
  const sold = outliers(months === 12 ? lately : market.sales, (s) => s.adjusted), v = sold.kept.map((s) => s.adjusted);
  const saleRows: Sale[] = sold.kept.map((s) => { const z = s.basis === "Land" ? s.land_sqft : s.built_up_sqft; return { dated: s.dated, name: [s.scheme, s.road].filter(Boolean).join(", ") || "Not named", size: z, price: s.price, psf: psfOf(s.price, z), source: s.source_name, url: s.source_url }; });
  let sale: Analysis["sale"] = null;
  if (v.length) {
    const value = median(v), all = outliers(market.sales, (s) => s.adjusted).kept, before = all.filter((s) => s.dated < year).map((s) => s.adjusted), after = all.filter((s) => s.dated >= year).map((s) => s.adjusted);
    sale = { ...stats(sold.kept.map((s) => s.price), saleRows.map((s) => s.psf)), value, latest: sold.kept.map((s) => s.dated).sort().at(-1)!, months, scope: sold.kept[0].scope, discount: below(value, price), gap: value - price, flagged: sold.flagged.length,
      spread: v.length > 1 ? (quarter(v, 0.75) - quarter(v, 0.25)) / value : 0, trend: before.length >= 3 && after.length >= 3 ? ((median(after) - median(before)) * 100) / median(before) : null };
    const p = saleRows.map((s) => s.psf).filter((x) => x !== null); if (p.length) sale.psf = median(p);
  }

  // Asking prices: the same development, or the same neighbourhood for a house whose development is not known
  const key = market.sales.find((s) => s.project)?.project ?? nameOf(h), landed = g !== null && g !== "High-rise" && g !== "Office";
  const me = units.get(h.key)?.key, seen = new Set<string>([me ?? h.key]), oldest = now / 1000 - r.days * 86400;
  const fits = (o: Hit, project: boolean) => {
    const b = o.ask!, z = sizeOf(o, basis);
    if (!sameState(a, b) || o.date < oldest || !usable(o) || groupOf(b.category, b.storeys) !== g || !agree(a.tenure, b.tenure) || !agree(h.more.bumi, o.more.bumi) || !agree(h.more.lot, o.more.lot) || !agree(h.more.renovation, o.more.renovation)) return false;
    if (!agree(h.more.bedrooms, o.more.bedrooms)) return false;
    if (!(project ? inProject(o, key) && (key.length >= 10 || agree(words(a.area), words(b.area))) : words(a.area) && words(a.area) === words(b.area))) return false;
    // Agents often leave the size of a flat out. The same block and the same number of bedrooms is close enough to count.
    return size && z ? near(z, size, tol) : project && !landed && h.more.bedrooms !== null && h.more.bedrooms === o.more.bedrooms;
  };
  const rivals = (project: boolean) => {
    const out: { ad: Ad; hit?: Hit }[] = []; let repeats = 0;
    for (const o of [...pool].filter((x) => x.key !== h.key && x.ask).sort((x, y) => y.date - x.date)) {
      if (!fits(o, project)) continue;
      const u = units.get(o.key);
      if (sameHome(o, h) || (u && u.key === me) || out.some((x) => x.hit && sameHome(x.hit, o)) || (u && (seen.has(u.key) || u.hit.key !== o.key))) { repeats += 1 + o.copies; continue; }
      if (u) seen.add(u.key);
      repeats += o.copies;
      out.push({ hit: o, ad: { source: "Telegram", name: o.title, size: o.more.size ?? o.more.land, price: o.price!, psf: psfOf(o.price!, o.more.size ?? o.more.land), dated: dayOf(o.date), url: o.url } });
    }
    return { out, repeats };
  };
  let project = Boolean(key), { out, repeats } = key ? rivals(true) : { out: [], repeats: 0 };
  const files = market.asks.filter((s) => s.scope === (project ? "Project" : "Area"));
  if (landed && size && out.length + files.length < r.adsMedium) { // too few in the taman itself
    seen.clear(); seen.add(me ?? h.key);
    const wide = rivals(false);
    if (wide.out.length > out.length) { ({ out, repeats } = wide); project = false; }
  }
  for (const s of market.asks.filter((x) => x.scope === "Project" || !project)) {
    const z = s.basis === "Land" ? s.land_sqft : s.built_up_sqft;
    if ((s.price === price && agree(z, size)) || out.some((x) => x.ad.price === s.price && agree(x.ad.size, z))) { repeats++; continue; }
    out.push({ ad: { source: s.source_name, name: s.scheme ?? h.title, size: z, price: s.price, psf: psfOf(s.price, z), dated: s.dated, url: s.source_url } });
  }
  const split = outliers(out.map((x) => x.ad), (x) => x.price), ads = split.kept;
  let ask: Analysis["ask"] = null;
  if (ads.length) {
    const by = new Map<string, number[]>();
    for (const x of ads) by.set(x.source, [...(by.get(x.source) ?? []), x.price]);
    const s = stats(ads.map((x) => x.price), ads.map((x) => x.psf));
    ask = { ...s, discount: below(s.median, price), rank: 1 + ads.filter((x) => x.price < price).length, scope: project ? "Project" : "Area", flagged: split.flagged.length, repeats, sources: [...by].map(([name, p]) => ({ name, n: p.length, average: mean(p), median: median(p) })) };
  }

  const sales = sale?.n ?? 0, n = ads.length, spread = sale?.spread ?? 1;
  const firm = sale?.scope === "Project" && basis !== "None" && spread <= 0.4;
  const confidence: Confidence = firm && sales >= r.salesHigh && n >= r.adsHigh && ask!.scope === "Project" && spread <= 0.25 && sale!.latest >= year ? "High" : firm && sales >= r.salesMedium && n >= r.adsMedium ? "Medium" : "Low";
  if (h.kind === "Auction") missing.push("This is an auction. The reserve price is where bidding starts");
  if (h.kind === "New Project") missing.push("This is a new project. The developer's price is not a resale price");
  if (h.more.teaser) missing.push("The price looks like a starting price, not the price of this home");
  // The buyer's place does not matter here: only whether it is known where this home is
  const lost = sale?.scope !== "Project" && h.missing.some((m) => /it may be nearby/.test(m));
  if (lost) missing.push("The place is only mentioned, so the home may be somewhere else");
  if (!g && basis !== "None") missing.push("The property type is not clear");
  if (!size && basis === "None") missing.push("The size is not stated");
  else if (!size) missing.push(`The ${basis === "Land" ? "land" : "built-up"} size is not stated`);
  if (sales < r.salesMedium) missing.push(sales ? `Only ${sales} completed ${sales === 1 ? "sale" : "sales"} of similar homes in 24 months, ${r.salesMedium} needed` : "No completed sales of similar homes in 24 months");
  else if (sale!.scope === "Area") missing.push("The sales are from the same area, not the same development");
  else if (spread > 0.4) missing.push("The sales are too far apart to trust one value");
  if (n < r.adsMedium) missing.push(n ? `Only ${n} competing ${n === 1 ? "ad" : "ads"} in ${r.days} days, ${r.adsMedium} needed` : `No competing ads in ${r.days} days`);
  const grade: Letter = h.kind !== "Subsale" || h.more.teaser || lost ? "U" : gradeOf(sale?.discount ?? null, ask?.discount ?? null, confidence, r);
  const over = (sale?.discount ?? 0) < 0 && (ask?.discount ?? 0) < 0;
  const known = (label: string, mine: string | null) => [label, mine ? `${mine}. Compared with ads that say so. NAPIC does not publish it` : "Not stated in this ad"] as [string, string];
  const homes = (rows: number, of: number, what: string) => `${rows} of ${of} completed sales have ${what} within ${r.size}%`;
  const builtMatches = h.more.size ? sold.kept.filter((s) => s.built_up_sqft && near(s.built_up_sqft, h.more.size!, tol)).length : 0;
  return {
    ...empty, grade, confidence, missing: grade === "U" ? missing : [], sale, ask, found: { sales, ads: n },
    labels: grade === "U" ? ["Insufficient data"] : grade === "C" ? [...(over ? ["Overpriced"] : ["Normal market price"]), "Low priority"] : LABELS[grade],
    cheapest: n >= 3 && price < ask!.low && confidence !== "Low",
    checks: [
      ["Property type", g ? `${a.category}, compared with the same type only` : "Not clear in this ad"],
      ...(landed ? [["Land area", h.more.land ? `${Math.round(h.more.land).toLocaleString("en-MY")} sqft. ${basis === "Land" ? homes(sales, sales, "a land area") : "Not used"}` : "Not stated in this ad"], ["Built-up area", h.more.size ? `${Math.round(h.more.size).toLocaleString("en-MY")} sqft. ${homes(builtMatches, sales, "a built-up area")}` : "Not stated in this ad"]] as [string, string][]
        : [["Built-up area", h.more.size ? `${Math.round(h.more.size).toLocaleString("en-MY")} sqft, compared by price per sqft` : "Not stated in this ad"]] as [string, string][]),
      ["Tenure", a.tenure ? `${a.tenure}, the other tenure is left out` : "Not stated in this ad"],
      known("Bedrooms", h.more.bedrooms ? String(h.more.bedrooms) : null), known("Bumi or non-bumi", h.more.bumi), ...(landed ? [known("Lot position", h.more.lot)] : []), known("Renovation", h.more.renovation),
    ],
    sales: saleRows.sort((x, y) => y.dated.localeCompare(x.dated)).slice(0, 40), ads: ads.sort((x, y) => x.price - y.price).slice(0, 60),
  };
}

/** Too few sales for a grade, yet clearly cheaper than other homes in the same development. This compares asking prices only, so it is never a grade. */
export function cheaperThanAds(h: Hit, a: Analysis | null | undefined, r: Rules = RULES): { pct: number; n: number } | null {
  const k = a?.ask;
  if (!a || !k || a.grade !== "U" || h.kind !== "Subsale" || h.rent || h.more.teaser || k.scope !== "Project" || k.n < 3 || k.discount < r.bAsk || (a.sale && a.sale.discount < 0) || a.missing.some((m) => /somewhere else/.test(m))) return null;
  return { pct: k.discount, n: k.n };
}

/** What to offer, from the same two figures the grade uses. */
export function negotiate(price: number, value: number | null, mid: number | null, r: Rules = RULES) {
  const top = value !== null && mid !== null ? Math.min((value * (100 - r.aSale)) / 100, (mid * (100 - r.aAsk)) / 100) : null;
  return { targets: value === null ? [] : [10, 15, 20, 25].map((pct) => ({ pct, price: (value * (100 - pct)) / 100, less: Math.max(0, price - (value * (100 - pct)) / 100) })), maxA: top, less: top === null ? null : Math.max(0, price - top) };
}

const rm = (n: number) => `RM${Math.round(n).toLocaleString("en-MY")}`;
/** Two decimals at most, cut so that a figure never looks better than it is. */
export const pct = (n: number) => `${(Math.trunc(Math.abs(n) * 100 + 1e-6) / 100).toLocaleString("en-MY")}%`;
const gap = (d: number, of: string) => (Math.abs(d) < 0.005 ? `sama dengan ${of}` : `${pct(d)} lebih ${d > 0 ? "rendah" : "tinggi"} daripada ${of}`);
export type Track = { first_price: number; last_price: number | null; drops: number; first_posted: string; prev_grade: string | null };

/** The explanation in simple Malay. Built from the figures with fixed sentences, so no advertisement goes to an AI service. */
export function explain(h: Hit, a: Analysis, r: Rules = RULES, track?: Track | null, now = Date.now()) {
  const price = h.price ?? 0, out: string[] = [], risks: string[] = [], { sale, ask } = a;
  if (h.price !== null) {
    const parts = [sale && `iaitu ${gap(sale.discount, "anggaran nilai berdasarkan transaksi")}`, ask && gap(ask.discount, "median harga iklan semasa")].filter(Boolean);
    out.push(parts.length ? `Unit ini diiklankan pada ${rm(price)}, ${parts.join(" dan ")}.` : `Unit ini diiklankan pada ${rm(price)}, tapi belum ada harga lain untuk dibandingkan.`);
  }
  if (a.grade === "A") out.push(`Gred A sebab kedua-dua syarat dipenuhi: sekurang-kurangnya ${r.aSale}% bawah nilai transaksi dan ${r.aAsk}% bawah median harga iklan.`);
  if (a.grade === "B") out.push(`Gred B sebab harganya sekurang-kurangnya ${r.bSale}% bawah nilai transaksi dan ${r.bAsk}% bawah median harga iklan, tapi belum cukup rendah untuk Gred A.`);
  if (a.grade === "C") out.push((sale!.discount < 0 && ask!.discount < 0) ? "Gred C sebab harganya lebih tinggi daripada nilai transaksi dan juga harga iklan unit lain." : "Gred C sebab harganya lebih kurang sama dengan harga pasaran.");
  if (a.grade === "U") out.push(h.kind === "Auction" ? "Unit lelong tidak digredkan, sebab harga rizab cuma harga mula bidaan." : h.kind === "New Project" ? "Projek baru tidak digredkan, sebab harga pemaju bukan harga subsale." : "Belum ada gred sebab data belum cukup. Semak sendiri dulu sebelum buat keputusan.");
  if (a.cheapest) out.push(`Unit ini yang paling murah antara ${ask!.n + 1} unit yang dibandingkan.`);
  else if (a.grade !== "U" && ask && ask.rank <= 3 && ask.n >= 5) out.push(`Unit ini merupakan antara pilihan paling murah ${ask.scope === "Project" ? "dalam projek yang sama" : "di kawasan yang sama"}.`);

  if ((sale?.discount ?? 0) >= 35 || (ask?.discount ?? 0) >= 35) risks.push("Harga ini luar biasa rendah. Tanya ejen sebabnya: mungkin lelong, jual sebahagian hak milik, atau salah harga.");
  if (sale?.scope === "Area") risks.push("Nilai transaksi datang dari kawasan yang sama, bukan projek yang sama. Anggap ia panduan kasar sahaja.");
  if (sale && sale.spread > 0.25) risks.push("Harga transaksi agak jauh beza antara satu sama lain, jadi nilai sebenar boleh lari.");
  if (sale && sale.months === 24) risks.push("Transaksi 12 bulan terakhir tak cukup, jadi data 24 bulan digunakan.");
  if (sale?.trend != null && sale.trend <= -5) risks.push(`Harga transaksi turun kira-kira ${pct(sale.trend)} berbanding setahun sebelumnya.`);
  if (ask && ask.sources.every((s) => s.name === "Telegram")) risks.push("Harga iklan cuma dari Telegram. Harga di portal belum dimasukkan.");
  if (h.ask?.tenure === "Leasehold") risks.push("Leasehold. Semak baki tempoh pajakan, sebab ia mempengaruhi loan dan nilai.");
  if (/^bumi/i.test(h.more.bumi ?? "")) risks.push("Lot bumi, jadi bilangan pembeli lebih terhad bila nak jual semula.");
  if (sale) risks.push("NAPIC tak nyatakan bilik, lot bumi, kedudukan lot atau ubah suai. Bandingkan keadaan unit masa viewing.");
  if (track && track.drops > 0) risks.push(`Harga dah turun ${track.drops} kali, daripada ${rm(track.first_price)}. Penjual mungkin boleh dirunding.`);
  if (track && (now - Date.parse(track.first_posted)) / DAY > 90) risks.push("Iklan ini dah lebih 90 hari. Sahkan unit masih ada.");

  const n = negotiate(price, sale?.value ?? null, ask?.median ?? null, r);
  const advice = a.grade === "U" && (h.kind !== "Subsale" || h.more.teaser) ? "Jangan guna angka ini untuk runding. Sahkan harga sebenar dengan ejen dulu."
    : n.maxA === null ? "Belum boleh cadangkan harga runding. Perlu nilai transaksi dan harga iklan unit lain."
    : `${a.grade === "U" ? "Ini panduan sahaja sebab data belum cukup. " : ""}${n.less! > 0 ? `Cuba runding sampai ${rm(n.maxA)} atau lebih rendah, iaitu kurang ${rm(n.less!)} daripada harga sekarang.${n.less! / price > 0.2 ? " Potongan ini besar, jadi mungkin susah dapat." : ""}` : `Harga sekarang dah bawah had Gred A (${rm(n.maxA)}). Sahkan unit masih ada dan buat viewing cepat.`}`;
  return { summary: out, risks, advice };
}

const ORDER: Record<Letter, number> = { A: 0, B: 1, C: 2, U: 3 }, SURE: Record<Confidence, number> = { High: 0, Medium: 1, Low: 2 };
export type Graded = { hit: Hit; a: Analysis | null; own?: Letter | null; track?: Track | null };
export type GradePick = { grade: "" | Letter; bmv: number; ask: number; confidence: "" | "High" | "Medium"; cheapest: boolean; belowSale: boolean; belowAsk: boolean; dropped: boolean; fresh: boolean; max: number; cheaper: boolean };
export const GRADE_ALL: GradePick = { grade: "", bmv: 0, ask: 0, confidence: "", cheapest: false, belowSale: false, belowAsk: false, dropped: false, fresh: false, max: 0, cheaper: false };
export const letterOf = (x: Graded): Letter => (x.a && x.a.grade !== "U" ? x.a.grade : x.own ?? "U");
export function pickGrades<T extends Graded>(rows: T[], p: GradePick, r: Rules = RULES, now = Date.now()): T[] {
  return rows.filter((x) => {
    const { a, hit, track } = x, g = letterOf(x);
    return (!p.grade || g === p.grade) && (!p.bmv || (a?.sale?.discount ?? -Infinity) >= p.bmv) && (!p.ask || (a?.ask?.discount ?? -Infinity) >= p.ask) && (!p.confidence || (a && SURE[a.confidence] <= SURE[p.confidence]))
      && (!p.cheapest || a?.cheapest) && (!p.belowSale || (a?.sale?.discount ?? 0) > 0) && (!p.belowAsk || Boolean(a?.ask && hit.price! < a.ask.average)) && (!p.cheaper || cheaperThanAds(hit, a, r)) && (!p.dropped || (track?.drops ?? 0) > 0)
      && (!p.fresh || (g === "A" && now / 1000 - hit.date < 7 * 86400)) && (!p.max || (hit.price ?? Infinity) <= p.max);
  });
}
export const SORTS = [["best", "Best deals first"], ["bmv", "Most below transaction value"], ["ask", "Most below other ads"], ["gap", "Largest price gap"], ["psf", "Lowest price per sqft"], ["new", "Newest"], ["sure", "Highest confidence"]] as const;
export type Sort = (typeof SORTS)[number][0];
export function sortGrades<T extends Graded>(rows: T[], by: Sort, r: Rules = RULES): T[] {
  const down = (f: (x: Graded) => number | null | undefined) => (x: Graded, y: Graded) => { const a = f(x) ?? -Infinity, b = f(y) ?? -Infinity; return a === b ? 0 : b - a; };
  const newest = down((x) => x.hit.date), bmv = down((x) => x.a?.sale?.discount), place = (x: Graded) => ORDER[letterOf(x)] - (cheaperThanAds(x.hit, x.a, r) && letterOf(x) === "U" ? 0.5 : 0), rank = (x: Graded, y: Graded) => place(x) - place(y), sure = (x: Graded, y: Graded) => SURE[x.a?.confidence ?? "Low"] - SURE[y.a?.confidence ?? "Low"];
  const first = { best: rank, bmv, ask: down((x) => x.a?.ask?.discount), gap: down((x) => x.a?.sale?.gap), psf: down((x) => (x.a?.psf ? -x.a.psf : null)), new: newest, sure }[by];
  return [...rows].sort((x, y) => first(x, y) || rank(x, y) || sure(x, y) || bmv(x, y) || newest(x, y));
}
