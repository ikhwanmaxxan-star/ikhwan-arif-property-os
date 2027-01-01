// A listing is shown by the name of its condo or housing area and the place, not by the advertisement's heading.
export type Named = { title: string; area?: string | null; city?: string | null; state?: string | null; category?: string | null };

const STATES = "kuala lumpur|selangor(?: darul ehsan)?|negeri sembilan|putrajaya|kl|n9|pj";
/** The kind of home and the sales talk in front of a name */
const LEAD = /^(?:(?:for (?:sale|rent)|untuk (?:dijual|disewa)|to let|wts|fully|partly|partially|nicely|newly|renovated|renovation|furnish(?:ed)?|freehold|leasehold|non[- ]?bumi|bumi|malay reserve[d]?|cheapest|murah|termurah\w*|rare|unit|corner(?: ?lot)?|cornerlot|end ?lot|intermediate|below market(?: value)?|bmv|new(?:ly)?|completed|brand|limited|hot|deal|repost|price|reduced?|turun|harga|single|double|triple|(?:one|two|three)(?= (?:storey|stry|sty|tingkat))|\d(?:\.5)?[ -]?(?:storey|stry|sty|tingkat|bilik)|storey|sty|terrace(?:d)?|teres|link|superlink|house|rumah|semi[- ]?d(?:etached)?|bungalow|banglo|town ?house|cluster|villa(?= at )|at|apartment|apartmen|appartment|apt|condominium|condominum|condo|flat|pangsapuri|service[d]? (?:residence|apartment)|shop (?:apartment|lot|office)|commercial|studio|duplex|penthouse|murah|kos rendah|low cost)\b|\d+(?:\.\d+)? ?(?:sqft|sf)\b|[\s:.,!*+\-–&/])+/i;
/** What follows a name and is not part of it */
const TAIL = new RegExp(`(?:[\\s,.\\-–!:*+&/]+|(?:\\b(?:${STATES}|apartment|apartmen|apt|condominium|condominum|condo|flat|for (?:sale|rent)|untuk (?:dijual|disewa)|freehold|leasehold|murah|termurah\\w*|below market(?: value)?|fully furnished|renovated|jom|je|\\d+ ?(?:sqft|sf))\\b)|\\bblo[ck]k? \\w+|\\blevel \\d+)+$`, "i");
/** A word that a condo or a housing area is usually called by */
const PLACE = /\b(?:taman|tmn|bandar|bdr|residensi|residences?|residency|desa|sri|seri|menara|villa|ville|court|heights?|hills?|park|pangsapuri|kampung|kg|seksyen|presint|precinct|precint|saujana|puteri|putra|indah|permai|impian|mutiara|setia|bukit|alam|jaya|perdana|vista|regency|avenue|green|tasik|lake|garden|damai|idaman|bestari|utama|prima|mas|emas|sg|sungai|pandan|puncak|lembah|menjalara|suria|damansara|cheras|ampang|kajang|semenyih|puchong|klang|bangi|rawang|setapak|kepong|sentul|nilai|seremban|gombak|sepang|banting|usj|ss\d+|pju\d*)\b|@/i;
const KIND = /\b(?:apartment|apartmen|apt|condominium|condominum|condo|flat|pangsapuri|residences?|residensi)\b/i;
/** Lines that are about the sale, never a name */
const TALK = /\b(?:owner|onwer|booking|book(?:ed|er)?|sold|loan|deposit|below|market|price|reduced?|turun|harga|asking|nett|cash ?back|downpayment|murah|viewing|whatsapp|contact|lelong|auction|telegram|link|agent|tenant(?:ed)?|bilik|parking|carpark|facilities|only|each|floor|spacious|balcony|privacy|facing|view|design|concept|unit|this|size|tiles|title|lot|road|access|layer|grant|exp|jual|sorry|sprry|mia|responsive|appoint|exclusive|investment|luxury|like|other|with|in the|walking|distance|near|dekat|nearby|minit|minutes?)\b|rm ?\d/i;

const clean = (s: string) => s.normalize("NFKC").replace(/\b(?:near|dekat|berdekatan|sebelah)\b.*$/i, " ").replace(/\([^)]*\)?|\[[^\]]*\]?/g, " ").replace(/[^\p{L}\p{N}\s,.@&'/|\-–:]/gu, " ").replace(/\brm ?[\d,.]+ ?(?:k|mil)?\b.*$/i, " ").replace(/\s+/g, " ").trim();
const proper = (s: string) => s.replace(/\bTMN\b/gi, "Taman").replace(/\p{L}+/gu, (w) => (w.length > 3 && (w === w.toUpperCase() || w === w.toLowerCase()) || /^(?:sri|seri|mas|bdr|jln)$/i.test(w) ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w));
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The name inside one line, or nothing. `heading`: the line the listing is titled by, where a bare "Xxx Condo" is a name. */
function nameIn(line: string, place: string, heading: boolean): string | undefined {
  const parts = clean(line).split(/\s*(?:[,|]| [-–] |:|\.\s)\s*/).filter(Boolean);
  const found = parts.flatMap((part) => {
    // "Le Jardine Condominium Pandan Indah Ampang": what follows the kind of home is where it is
    let s = part.replace(LEAD, "").replace(/^(.*?\p{L}{3}.*?)\s+(?:apartment|apartmen|condominium|condominum|condo)\b.*$/iu, "$1");
    for (let before = ""; before !== s;) {
      before = s; s = s.replace(TAIL, "");
      // "Sri Gotong Batu Caves": the area comes off the end, as long as a name stays in front of it
      if (place) { const cut = s.replace(new RegExp(`[\\s,]+(?:${escape(place)})$`, "i"), ""); if (cut.split(" ").length > 1) s = cut; }
    }
    if (s.length < 3 || s.length > 50 || s.split(" ").length > 7 || TALK.test(s) || !/\p{L}{3}/u.test(s)) return [];
    return PLACE.test(s) || (heading && KIND.test(part)) ? [s] : [];
  });
  return found.find((s) => !/^(?:jalan|jln|lorong)\b/i.test(s)) ?? found[0];
}

export function shortName(l: Named, post?: string | null): string {
  const place = (l.area || l.city || "").trim();
  let name = nameIn(l.title, place, true);
  for (const line of name ? [] : (post ?? "").split("\n").filter((x) => x.trim()).slice(0, 14)) if ((name = nameIn(line, place, false))) break;
  // A heading that is not sales talk is kept whole: it may well be the name
  if (!name) { const own = clean(l.title).replace(LEAD, "").replace(TAIL, ""); if (!TALK.test(own) && /\p{L}{3}/u.test(own)) return l.title; }
  name = name ? proper(name) : l.category || "Property";
  const where = place || l.state || "";
  return where && !name.toLowerCase().includes(where.toLowerCase()) ? `${name}, ${where}` : name;
}

type Row = Named & { id: string; property_id?: string | null };
type Client = { from: (t: "master_listings") => { select: (c: "id, description") => { in: (k: "id", v: string[]) => PromiseLike<{ data: { id: string; description: string | null }[] | null }> } } };
/** Rows of a list, each under its short name. The user's own properties keep the title the user typed. */
export async function withNames<T extends Row>(db: unknown, rows: T[]): Promise<T[]> {
  if (!rows.length) return rows;
  const { data } = await (db as Client).from("master_listings").select("id, description").in("id", rows.map((r) => r.id));
  const posts = new Map(data?.map((x) => [x.id, x.description]));
  return rows.map((r) => (r.property_id ? r : { ...r, title: shortName(r, posts.get(r.id)) }));
}
