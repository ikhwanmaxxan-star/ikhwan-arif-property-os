import { parseBuyer, type Criteria } from "./buyer.ts";
import { draftsFromMessage, splitListings, type Defaults, type Draft } from "./import.ts";

// Decides what a group or channel message is, with fixed rules only. No message goes to any AI service.
export const KINDS = ["WTS", "For Rent", "Auction", "New Project", "WTB", "Want To Rent", "Irrelevant"] as const;
export type Kind = (typeof KINDS)[number];
export type Wanted = { message: string; criteria: Criteria; phone: string };
export type Reading = { kind: Kind; drafts: Draft[]; wanted: Wanted[] };

const clean = (s: string) => s.normalize("NFKC").toLowerCase();
const BUY = /\b(wtb|w\.t\.b|want(?:ed|ing)? to buy|nak beli|mahu beli|cari beli)\b/, HIRE = /\b(want(?:ed|ing)? to rent|(?:nak|mahu|cari|mencari)(?: \w+){0,3} (?:sewa|disewa)|looking (?:for )?(?:\w+ ){0,3}to rent)\b/;
/** Someone is searching for a property, rather than for a buyer or tenant. */
const SEEK = /\b((?:my |our |have |ada |got )?(?:serious |ready |cash |genuine )*(?:buyer|client|customer|pembeli|tenant|penyewa)s?(?: \w+){0,3} (?:looking|cari|mencari|nak|want|need|searching)|(?:looking|searching) for (?:a |an )?(?!(?:\w+ )?(?:buyer|tenant|agent|investor|pembeli|penyewa|ejen))|(?:urgent(?:ly)? )?(?:cari|mencari) (?!(?:pembeli|penyewa|buyer|tenant|agent|ejen|investor))|wanted\s*[:!])/;
const SELL = /\b(wts|w\.t\.s|want to sell|for sale|untuk dijual|utk dijual|dijual|subsale|jual)\b/, LET = /\b(wtl|w\.t\.l|want to let|for rent|to let|untuk disewa|utk disewa|disewakan|untuk sewa|rumah sewa|bilik sewa|room for rent)\b/;
/** Only an auction has a reserve price, a bidder or an auction date. */
const BID = /\b(reserved? price|harga (?:rizab|rezab|simpanan)|r\.?p\.? ?[:=-]? ?rm ?\d|auction (?:date|price|day)|(?:tarikh|harga|hari) lelong(?:an)?|date of auction|proclamation of sale|bidders?|pembida|e-?lelong|(?:non[ -]?)?laca\b)/, LELONG = /\b(auctions?|lelong(?:an)?)\b/;
/** "Bukan lelong" and an agent's list of services are not an auction. */
const NOT_BID = /\b(?:bukan|not|non|no|tiada|tak) ?-?(?:an |unit |rumah )?(?:auctions?|lelong(?:an)?)\b|\bsub ?-?sales?\b[^\n]{0,30}\b(?:auctions?|lelong)|\b(?:auctions?|lelong)\b[^\n]{0,30}\bsub ?-?sales?\b/g;
const isAuction = (t: string) => { const rest = t.replace(NOT_BID, " "); return BID.test(rest) || LELONG.test(rest); };
/** How a home is sold. Auction lists do not always say so: their channel does, or they give the unit's full postal address as its name. */
export function saleKind(text: string, title: string, channel: string, offer?: string): "Subsale" | "Auction" | "New Project" {
  const t = clean(text);
  if (offer === "Auction" || isAuction(t)) return "Auction";
  const subsale = /\bsub ?-?sale\b/.test(t) || t.search(NOT_BID) >= 0;
  if (!subsale && (LELONG.test(clean(channel).replace(NOT_BID, " ")) || /^\W*(?:unit|parcel|petak|lot|no)\b.*\d.*\b\d{5}\b/i.test(title))) return "Auction";
  return offer === "New Project" ? "New Project" : "Subsale";
}
const PROJECT = /\b(new (?:project|launch|development|property launch)|projek baru|pelancaran|developer (?:unit|price|package)|direct developer|dari(?:pada)? pemaju|early bird|under construction|vvip preview)\b/;

const first = (t: string, ...res: RegExp[]) => Math.min(...res.map((r) => { const m = r.exec(t); return m ? m.index : Infinity; }));

export function readMessage(text: string, d: Defaults = {}): Reading {
  const none: Reading = { kind: "Irrelevant", drafts: [], wanted: [] };
  if (text.replace(/https?:\S+/g, "").replace(/[^\p{L}\p{N}]/gu, "").length < 12) return none;
  const t = clean(text);
  // Footers such as "WTS / WTB welcome" come last, so the word that comes first decides. "WTR" means want to rent.
  const wtr = LET.test(t) ? Infinity : first(t, /\b(wtr|w\.t\.r)\b/), ask = Math.min(first(t, BUY, HIRE), wtr), offer = first(t, SELL, LET), seek = first(t, SEEK);
  // An advertisement that already gave its price is still an advertisement when it mentions buyers at the end
  const late = ask > 40 && ask < Infinity && offer === Infinity && /\brm\s*\d|\d\s*k\b/.test(t.slice(0, ask)) && readMessageBefore(text.slice(0, ask), d);
  if (late) return late;
  if (ask < offer || (ask === Infinity && offer === Infinity && seek < Infinity) || (seek < 40 && seek < offer)) {
    const parts = splitListings(text), several = parts.length > 1 && parts.every((p) => useful(parseBuyer(p.text).criteria));
    const wanted = (several ? parts.map((p) => p.text) : [text]).map((x): Wanted => {
      const b = parseBuyer(x), rent = HIRE.test(clean(x)) || wtr < Infinity;
      return { message: x.slice(0, 4000), criteria: rent ? { ...b.criteria, txn: "For Rent" } : b.criteria, phone: b.phone || parseBuyer(text).phone };
    }).filter((w) => useful(w.criteria));
    return wanted.length ? { kind: wanted[0].criteria.txn === "For Rent" ? "Want To Rent" : "WTB", drafts: [], wanted } : none;
  }
  const drafts = draftsFromMessage(text, { ...d, transaction_type: d.transaction_type ?? (LET.test(t) && !SELL.test(t) ? "For Rent" : offer < Infinity ? "For Sale" : undefined) });
  const said = offer < Infinity || isAuction(t) || PROJECT.test(t);
  const good = drafts.filter(({ fields: f }) => {
    const price = f.asking_price || f.rental_price, place = f.area || f.city || f.project_name || f.full_address, facts = [f.category, f.bedrooms, f.built_up_sqft, f.land_sqft, f.tenure].filter(Boolean).length;
    return price ? Boolean(place && (facts || said)) || facts >= 2 : said && Boolean(place && facts);
  });
  if (!good.length) return none;
  const special = isAuction(t) ? "Auction" : PROJECT.test(t) ? "New Project" : null;
  if (special) for (const x of good) x.fields.offer = special;
  return { kind: special ?? (good[0].fields.transaction_type === "For Rent" ? "For Rent" : "WTS"), drafts: good, wanted: [] };
}

function readMessageBefore(text: string, d: Defaults): Reading | null { const r = readMessage(text, d); return r.drafts.length ? r : null; }

/** A place, budget or type at the least. Anything less is conversation. */
const useful = (c: Criteria) => c.reqs.filter((r) => ["location", "price_max", "category", "storeys", "bedrooms"].includes(r.key)).length >= 2;
