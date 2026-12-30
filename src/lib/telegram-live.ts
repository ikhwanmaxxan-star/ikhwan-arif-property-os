// Turns a buyer's words into Telegram searches, and Telegram's answers into listings that fit.
// Everything happens in the browser with fixed rules. Results are shown once and never stored.
import { readMessage, saleKind } from "./classify.ts";
import { formatRM } from "./format.ts";
import { hash, type Draft } from "./import.ts";
import { AREAS, lowestOfRevised, PLACE_NAMES, parseSearch, type SearchIntent } from "./listing-text.ts";

export type LiveMessage = { id: number; date: number; text: string; chat: { id: number; title: string; username?: string; group: boolean; linkable: boolean } };
export type Hit = {
  key: string; title: string; price: number | null; rent: boolean; facts: string[]; area: string; date: number; channel: string; url: string | null; copies: number; missing: string[]; kind: ReturnType<typeof saleKind>; ask: AdFacts | null; category: string;
  /** Set when it is offered both ways and shown for sale: the rent, or null when that is not stated. */
  alsoRent?: number | null;
  more: AdMore;
};
/** What else tells one home from another. The phone number is only a fingerprint, so it cannot be read back. */
export type AdMore = { bedrooms: number | null; bumi: string | null; lot: string | null; renovation: string | null; floor: string | null; size: number | null; land: number | null; seller: string; wording: string; teaser: boolean; single: boolean };
/** What a price is compared on. */
export type AdFacts = { title: string; project_name: string | null; area: string | null; city: string | null; state: string; category: string | null; storeys: number | null; tenure: string | null; built_up_sqft: number | null; land_sqft: number | null; asking_price: number };
export type LiveResults = { good: Hit[]; check: Hit[]; gone: number; other: number;
  /** Links of posts that now say sold or booked. */
  closed: string[] };
export type Plan = { intent: SearchIntent; queries: string[]; places: string[][];
  /** Names of two words or more, such as "Sri Rakyat". Each is a list of spellings, and the words must stand together. */
  names: string[][] };

const plain = (s: string) => ` ${s.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}']+/gu, " ").trim()} `;
const has = (low: string, words: string[]) => words.some((w) => low.includes(plain(w)));

/** Words about the enquiry, not about the property. */
const FILLER = /\b(?:lead|buyer|client|customer|pembeli|penyewa|tenant|ada|saya|aku|nak|mahu|cari|carikan|looking|for|bajet|budget|budjet|max|tempat|kawasan|area|rumah yang|property|properti|dekat|kat)\b(?!\s*:)/gi;

const BY_LENGTH = PLACE_NAMES.flatMap((g) => g.map((w): [string, string[]] => [w, g])).sort((a, b) => b[0].length - a[0].length);
const at = (q: string, g: string[]) => Math.min(...g.map((w) => plain(q).indexOf(plain(w))).filter((i) => i >= 0));

/** Words that describe a home. They may stand anywhere in the advertisement and are never part of a name. */
const LOOSE = new Set(("lrt mrt ktm urgent segera desperate cepat firesale bmv lelong auction cantik nego negotiable view lake pool sekolah school masjid surau hospital mall gated guarded new baru cash deposit zero loan " +
  "tenanted vacant kosong end balcony balkoni lift parking kitchen dapur extended big besar kecil facing").split(" "));
const OPTIONAL = ["taman", "tmn", "residensi", "residence", "residency"];

/** Takes words that were typed next to each other out of the loose terms, and makes one name of them. `low` has a bar where a known place stood. */
function takeNames(low: string, terms: string[][]) {
  const runs: string[][][] = [[]], used = new Set<string[]>();
  for (const w of low.trim().split(/\s+/)) {
    const t = LOOSE.has(w) ? undefined : terms.find((x) => x.includes(w));
    if (t) { runs.at(-1)!.push(t.filter((x) => !x.includes(" "))); used.add(t); } else if (runs.at(-1)!.length) runs.push([]);
  }
  const found = runs.filter((r) => r.length > 1);
  const names = found.map((run) => {
    const spelled = run.map((x) => (x.includes("sri") || x.includes("seri") ? [x[0], x[0] === "sri" ? "seri" : "sri"] : x));
    const short = run.length > 2 && OPTIONAL.includes(run[0][0]) ? [spelled, spelled.slice(1)] : [spelled];
    const all = short.flatMap((s) => s.reduce<string[]>((a, x) => (a.length ? a.flatMap((p) => x.map((w) => `${p} ${w}`)) : x), []));
    return [...new Set([...all, ...all.map((n) => n.replaceAll(" ", "")).filter((n) => n.length >= 7)])];
  });
  const inName = new Set(found.flat().map((x) => x[0]));
  return { names, terms: terms.filter((t) => !(used.has(t) && inName.has(t[0]))) };
}

/** Telegram finds words, not prices. It is asked for the place, in each spelling agents use; the rest is checked here. */
export function planSearch(q: string): Plan {
  const intent = parseSearch(q.replace(FILLER, " "));
  // Several places mean any of them: "Shah Alam atau Setia Alam"
  const known: string[][] = [];
  let low = plain(q);
  for (const [w, group] of BY_LENGTH) if (low.includes(plain(w))) { low = low.replaceAll(plain(w), " | "); if (!known.includes(group)) known.push(group); }
  known.sort((a, b) => at(q, a) - at(q, b));
  const named = known.flat().join(" ").split(" ");
  intent.terms = intent.terms.filter((t) => !t.every((w) => w.split(" ").every((x) => named.includes(x))));
  const title = (w: string) => (w.length < 4 ? w.toUpperCase() : w.replace(/\b\w/g, (c) => c.toUpperCase()));
  const taken = takeNames(low, intent.terms);
  intent.terms = taken.terms;
  // "Sri Rakyat atau Sri Contoh" means either of them
  const names = taken.names.length > 1 && / (atau|or) /.test(low) ? [taken.names.flat()] : taken.names;
  const left = [...taken.names.map((n) => n[0].replace(/\b\w/g, (c) => c.toUpperCase())), ...intent.terms.map((t) => title(t[0]))];
  intent.understood = [...known.map((g) => title(g[0])), ...left, ...intent.understood.filter((u) => !u.startsWith("“") && !known.some((g) => g.includes(u.toLowerCase())) && !left.some((l) => l.toLowerCase() === u.toLowerCase() || taken.names.some((n) => n[0].split(" ").includes(u.toLowerCase()))))];
  const places = known.length ? known : intent.terms.length || names.length ? [] : intent.places;
  const spelled = (g: string[]) => g.filter((w) => w.length > 3 || w === "pj").slice(0, 3);
  // A name is the most exact thing to ask for: as typed, in its other spelling, and as one word. Agents write "Seksyen 27" in four ways.
  const queries = names.length ? taken.names.flatMap((n) => [...n.filter((x) => x.includes(" ")).slice(0, /^se[ck]/.test(n[0]) ? 4 : 2), ...n.filter((x) => !x.includes(" ")).slice(0, 1)])
    : places.length ? places.flatMap(spelled)
    : intent.terms.length ? [intent.terms.map((t) => t[0]).join(" ")]
    : intent.filters.category?.length ? [intent.filters.category[0]] : [];
  return { intent, places, names, queries: [...new Set(queries)].slice(0, 6) };
}

export const linkTo = ({ chat, id }: LiveMessage) => (chat.username ? `https://t.me/${chat.username}/${id}` : chat.linkable ? `https://t.me/c/${chat.id}/${id}` : null);

const STATE_OF = new Map(Object.entries(AREAS).map(([a, s]) => [a.toLowerCase(), s])), STATES = new Set(Object.values(AREAS).flatMap((s) => (s ? [s.toLowerCase()] : [])));
const stateOf = (area: string) => STATE_OF.get(area.toLowerCase()) ?? null;
const GONE = ["Reserved", "Sold", "Rented", "Withdrawn"];
const CHOICES = ["tenure", "bumi_status", "title_type", "furnishing", "lot_position"] as const;

/** "From RM300k" is a starting price for several homes, not the price of this one. */
const TEASER = /\b(?:from|start(?:s|ing)?(?: (?:from|price|at))?|bermula(?: dari(?:pada)?)?|serendah|as low as|harga dari(?:pada)?)\s*:?\s*(?:only\s*)?(?:rm|myr)\s*\d|\brm\s*[\d.,]+\s*(?:k|juta|mil)?\s*(?:onwards?|ke atas|\+\+)/i;
/** Signs of a unit in a block, for advertisements that never name the type. */
const BLOCK = /\b(?:condo\w*|kondo\w*|apartments?|apt|pangsapuri|flat|ppr|studio|soho|serviced? (?:residence|apartment)|residensi|kelumpuk|blok|block|lift)\b/i;
const NEAR = /\b(?:near(?:by|est)?|close to|next to|opposite|beside|behind|sebelah|bersebelahan|depan|belakang|seberang|jiran|dekat|berdekatan|berhampiran|hampir|access(?:ible)?|akses|\d+ ?(?:min\w*|km))\b/i;

/** Agents call the same block an apartment, a flat or a condo. Once it is named, any of them is the right one. */
const HIGH_RISE = /apartment|condo|flat|studio|soho|residence/i;
const PRAISE = "nice|murah|cheap|cheapest|best|good|unit|hot|rare|limited|corner|renovated|reno|furnished|fully|partly|basic|freehold|leasehold|bumi|non|sale|sell|jual|dijual|untuk|for|the|this|an|a|low|high|floor|level|tingkat|below|under|market|value|super|cosy|cozy|spacious|luas|cantik|affordable|mampu|milik|kos|rendah|sederhana|cost|medium|bank|new|baru|and|dan|at|di|in|with|service|serviced|services|bilik|room|rooms|bedroom|bedrooms|listing|area|strategic|strategik|bawah|harga|rumah|walk|up|kosong|vacant|tenanted|urgent|investment|pelaburan".split("|");
const KNOWN = new Set([...PRAISE, ...LOOSE, ...PLACE_NAMES.flat().flatMap((w) => w.split(" "))]);
/** The heading names another development: "Sri Contoh", "Taman Contoh" or "Contoh Apartment". */
const namesOther = (title: string) => {
  const w = plain(title).trim().split(" "), own = (x?: string) => !!x && /^\p{L}{3,}$/u.test(x) && !KNOWN.has(x) && !BLOCK.test(x);
  return w.some((x, i) => (/^(?:sri|seri|taman|tmn|vista|residensi|desa|pangsapuri|ppr|flat|apartments?|condo\w*|kondo\w*)$/.test(x) && own(w[i + 1])) || (/^(?:apartments?|apt|condo\w*|kondo\w*|residences?|residency|flat|heights|court)$/.test(x) && own(w[i - 1])));
};

export function readHits(messages: LiveMessage[], { intent, places, names }: Plan): LiveResults {
  const f = intent.filters, out: LiveResults = { good: [], check: [], gone: 0, other: 0, closed: [] };
  const seen = new Map<string, Hit>(), rest = intent.terms;
  const met = new Set<string>();
  const wanted = places.map((p) => stateOf(p[0]) ?? p[0]), states = rest.some((t) => t.some((w) => w === "south" || w === "selatan")) || wanted.some((s) => !STATES.has(s.toLowerCase())) ? [] : wanted.map((s) => s.toLowerCase());
  for (const m of [...messages].sort((a, b) => b.date - a.date)) {
    const id = `${m.chat.id}/${m.id}`;
    if (met.has(id)) continue; // the same post, found by two spellings
    met.add(id);
    let drafts: Draft[];
    try { drafts = readMessage(m.text).drafts; } catch { drafts = []; }
    if (!drafts.length) { out.other++; continue; }
    const whole = plain(m.text), own = plain(m.text.split("\n").filter((l) => !NEAR.test(l)).join(" \n "));
    const landed = f.category?.includes("Bungalow") && !f.category.some((c) => BLOCK.test(c));
    const block = names.length > 0 && !!f.category?.some((c) => HIGH_RISE.test(c));
    let used = false;
    for (const [n, d] of drafts.entries()) {
      const v = d.fields, rent = f.txn ? f.txn === "For Rent" : v.transaction_type === "For Rent";
      if (d.error) continue;
      const num = (k: string) => (v[k] ? Number(v[k]) : null);
      const price = num(rent ? "rental_price" : "asking_price"), beds = num("bedrooms");
      const outside = (x: number | null, lo?: number, hi?: number) => x !== null && ((lo !== undefined && x < lo) || (hi !== undefined && x > hi));
      const txnWrong = f.txn && v.transaction_type && v.transaction_type !== f.txn && v.transaction_type !== "For Sale / Rent";
      if (txnWrong || outside(price, f.price_min, f.price_max) || outside(beds, f.bedrooms_min) || outside(num("bathrooms"), f.bathrooms_min)
        || outside(num("storeys"), f.storeys_min, f.storeys_max) || outside(num("built_up_sqft"), f.built_up_sqft_min, f.built_up_sqft_max) || outside(num("land_sqft"), f.land_sqft_min, f.land_sqft_max)
        || outside(num("built_up_sqft") ?? num("land_sqft"), f.size_min, f.size_max)
        || (landed && !v.category && (v.floor_level || BLOCK.test(v.title)))
        || (f.category && v.category && !f.category.includes(v.category) && !(block && HIGH_RISE.test(v.category))) || CHOICES.some((k) => f[k] && v[k] && !f[k]!.includes(v[k]))
        || rest.some((t) => !has(whole, t))) continue;
      // A name has to be this advertisement's own. "5 min to Sri Rakyat" is about somewhere else.
      const lines = names.length ? (drafts.length > 1 ? v.description || v.title : m.text).split("\n").map((l) => l.split(NEAR)[0]).filter((l) => /\p{L}/u.test(l)) : [];
      const called = plain([v.title?.split(NEAR)[0], v.project_name, v.full_address, ...lines.slice(0, 6)].filter(Boolean).join(" \n "));
      if (names.some((x) => !has(called, x))) continue;
      // The heading says "Sri Contoh", and the name that was asked for only comes up in a later line
      const heading = plain([v.title, v.project_name].filter(Boolean).join(" ").split(NEAR)[0]);
      if (names.some((x) => !has(heading, x)) && [v.title, v.project_name].some((x) => x && namesOther(x))) continue;
      // Agents name the better known town next door. A home in another state is never in the place that was asked for.
      const home = v.area ? stateOf(v.area) : null;
      if (home && states.length && !states.includes(home.toLowerCase()) && !names.length && !places.some((p) => has(plain(v.area), p))) continue;
      used = true;
      if (GONE.includes(v.availability)) { out.gone++; const link = linkTo(m); if (link && drafts.length === 1) out.closed.push(link); continue; }
      // The name or area says where it is. A place found only further down is often just nearby.
      const where = plain([v.title, v.project_name, v.area, v.full_address].filter(Boolean).join(" "));
      const missing: string[] = [], size = num("built_up_sqft"), land = num("land_sqft");
      const here = !places.length || places.some((p) => (has(where, p) && has(own, p)) || p[0] === v.state?.toLowerCase());
      if (!here) missing.push(v.area && !places.some((p) => p[0] === v.area.toLowerCase()) ? `This one is in ${v.area}. The place you want is only mentioned` : "Place is only mentioned, it may be nearby");
      if (price === null) missing.push(rent ? "Rent not stated" : "Price not stated");
      if (f.category && !v.category && !(block && land === null)) missing.push("Type not stated");
      if (f.bedrooms_min && beds === null) missing.push("Bedrooms not stated");
      const words = drafts.length > 1 ? v.description || v.title : m.text;
      // "Pangsapuri PPR Contoh" or "Menara Contoh" with rooms and no land is a unit in a block, whatever its exact type
      const inBlock = !v.category && land === null && !v.storeys && (size !== null || beds !== null) && (BLOCK.test(`${v.title} ${v.project_name ?? ""}`) || (beds !== null && /\bmenara\b/i.test(v.title)));
      const hit: Hit = {
        more: { bedrooms: beds, bumi: v.bumi_status ?? null, lot: v.lot_position ?? null, renovation: v.renovation ?? null, floor: v.floor_level ?? null, size, land, single: drafts.length === 1, teaser: TEASER.test(words.normalize("NFKC").split("\n").map(lowestOfRevised).join("\n")),
          seller: v.agent_phone ? hash(v.agent_phone.replace(/\D/g, "").replace(/^6/, "")) : "", wording: hash(plain(words.replace(/https?:\S+/g, " ")).replace(/[\d.,]+ ?(?:k|m|mil|million|juta|ribu)?\b/g, " ").replace(/\s+/g, " ")) },
        key: `${id}#${n}`, title: v.title, price, rent, category: v.category ?? "", ...(!rent && v.transaction_type === "For Sale / Rent" && { alsoRent: num("rental_price") }), area: v.area ?? "", date: m.date, channel: m.chat.title, url: linkTo(m), copies: 0, missing, kind: saleKind(drafts.length > 1 ? `${v.description ?? ""}\n${m.text.split("\n")[0]}` : m.text, v.title, m.chat.title, v.offer),
        ask: price && !rent && v.state ? { title: v.title, project_name: v.project_name ?? null, area: v.area ?? null, city: v.city ?? null, state: v.state, category: v.category ?? (inBlock ? "Apartment" : null), storeys: num("storeys"), tenure: v.tenure ?? null, built_up_sqft: size, land_sqft: land, asking_price: price } : null,
        facts: [v.category, beds !== null && `${beds} bedrooms`, v.bathrooms && `${v.bathrooms} bathrooms`, size && `${size.toLocaleString("en-MY")} sqft`, land && `Land ${land.toLocaleString("en-MY")} sqft`, v.tenure, v.bumi_status].filter(Boolean) as string[],
      };
      // Agents post one advertisement in many groups: the newest is shown, the others are counted
      const same = hash(`${plain(v.title)}|${price}|${size}|${v.agent_phone?.replace(/\D/g, "").replace(/^6/, "") ?? whole}|${v.floor_level ?? ""}`), first = seen.get(same);
      if (first) { first.copies++; continue; }
      seen.set(same, hit);
      out[missing.length ? "check" : "good"].push(hit);
    }
    if (!used) out.other++;
  }
  const away = (h: Hit) => Number(/only mentioned/.test(h.missing[0] ?? ""));
  out.check.sort((a, b) => away(a) - away(b)); // the right place first, then nearby
  if (f.sort === "price_asc") out.good.sort((a, b) => (a.price ?? 0) - (b.price ?? 0));
  return out;
}

export const priceText = (h: Hit) => (h.price === null ? "Price not stated" : `${formatRM(h.price)}${h.rent ? " / month" : ""}`);
