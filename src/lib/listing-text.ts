// Reads Malaysian property shorthand in English and Bahasa Malaysia with fixed rules
// (no AI, nothing leaves the app). Used for the search bar and for pasted listings.
// Kept free of imports so tests/listing-text.test.mjs can run it directly.

const TERRACES = ["Terrace House", "Single Storey Terrace", "Double Storey Terrace", "Triple Storey Terrace"];
const LANDED = [...TERRACES, "Townhouse", "Semi-Detached", "Bungalow"];
const HIGHRISE = ["Condominium", "Apartment", "Serviced Residence", "Flat", "Studio"];
const LANDS = ["Land", "Residential Land", "Commercial Land", "Industrial Land", "Agricultural Land"];

// Longest and most specific phrases first; each match is removed before the next is tried.
const CATEGORY_WORDS: [RegExp, string[]][] = [
  [/\b(industrial land|industry land|tanah (industri|perindustrian|kilang))\b/, ["Industrial Land"]],
  [/\b(agricultur\w* land|agri land|farm land|tanah (pertanian|kebun|agriculture|agri)|dusun|estate land)\b/, ["Agricultural Land"]],
  [/\b(commercial land|tanah (komersial|komersil|perniagaan))\b/, ["Commercial Land"]],
  [/\b(residential land|bungalow (land|lot)|banglo lot|tanah (kediaman|perumahan|lot|banglo))\b/, ["Residential Land"]],
  [/\b(serviced? (apartments?|apt|residences?|suites?)|sri?viced residences?|pangsapuri (servis|perkhidmatan))\b/, ["Serviced Residence"]],
  [/\b(semi[ -]?d(etached)?|rumah berkembar|berkembar|semid)\b/, ["Semi-Detached"]],
  [/\b(town ?houses?|rumah bandar)\b/, ["Townhouse"]],
  [/\b(bungalows?|banglo|bunglow|detached house)\b/, ["Bungalow"]],
  [/\b((rumah )?(teres|teras)|terraced?( houses?)?|link(ed)?[ -]?houses?|terrace house)\b/, TERRACES],
  [/\b(condominiums?|condos?|kondo(minium)?)\b/, ["Condominium"]],
  [/\b(apartments?|apartmen|apartement|apt|pangsapuri)\b/, ["Apartment"]],
  [/\b(flats?|flet|rumah pangsa|ppr)\b/, ["Flat"]],
  [/\b(studios?)\b/, ["Studio"]],
  [/\b(shop ?(lots?|houses?|offices?)|shops?|rumah kedai|lot kedai|kedai)\b/, ["Shoplot"]],
  [/\b(factory|factories|kilang)\b/, ["Factory"]],
  [/\b(warehouses?|gudang)\b/, ["Warehouse"]],
  [/\b(offices?|pejabat)\b/, ["Office"]],
  [/\b(industrial|industri|perindustrian)\b/, ["Factory", "Warehouse", "Industrial Property", "Industrial Land"]],
  [/\b(commercial|komersial|komersil)\b/, ["Shoplot", "Office", "Commercial Property", "Commercial Land"]],
  [/\b(landed|rumah atas tanah)\b/, LANDED],
  [/\b(high[ -]?rise)\b/, HIGHRISE],
  [/\b(lands?|tanah)\b/, LANDS],
];

const STATE_WORDS: [RegExp, string][] = [
  [/\b(kuala lumpur|k\.?l|wp kl|wilayah persekutuan)\b/, "Kuala Lumpur"], [/\b(selangor|sgor|slgr|sel)\b/, "Selangor"],
  [/\b(negeri sembilan|n\.? ?sembilan|n9|nsembilan)\b/, "Negeri Sembilan"], [/\bputrajaya\b/, "Putrajaya"], [/\b(johore?)\b/, "Johor"],
  [/\bkedah\b/, "Kedah"], [/\bkelantan\b/, "Kelantan"], [/\blabuan\b/, "Labuan"], [/\b(melaka|malacca)\b/, "Melaka"], [/\bpahang\b/, "Pahang"],
  [/\bperak\b/, "Perak"], [/\bperlis\b/, "Perlis"], [/\b(pulau pinang|penang)\b/, "Pulau Pinang"], [/\bsabah\b/, "Sabah"], [/\bsarawak\b/, "Sarawak"],
  [/\bterengganu\b/, "Terengganu"],
];

// Spellings that mean the same place or word. Any of them finds the others.
const SAME: string[][] = [
  ["petaling jaya", "pj"], ["subang jaya", "sj"], ["shah alam", "s alam", "sa"], ["taman tun dr ismail", "ttdi"], ["damansara", "dsara", "d'sara"],
  ["bukit jalil", "bkt jalil"], ["seri kembangan", "sri kembangan", "sk"], ["ara damansara", "ara dsara"], ["kota damansara", "kota dsara"],
  ["mont kiara", "mont' kiara", "mk"], ["bandar baru bangi", "bbb"], ["bandar mahkota cheras", "bmc"], ["bandar tasik selatan", "bts"],
  ["wangsa maju", "wm"], ["sri petaling", "seri petaling"], ["seri hartamas", "sri hartamas"], ["old klang road", "jalan klang lama", "okr"],
  ["keramat", "kramat"], ["setiawangsa", "setia wangsa"], ["port dickson", "pd"], ["sungai buloh", "sg buloh", "sungai buluh"], ["sungai long", "sg long"],
  ["cyberjaya", "cyber jaya"], ["puncak alam", "pcak alam"], ["bandar sunway", "sunway"], ["kampung", "kg", "kampong"], ["taman", "tmn"],
  ["bandar", "bdr"], ["bukit", "bkt"], ["sungai", "sg"], ["jalan", "jln"], ["seksyen", "section", "seksen", "sek"], ["residensi", "residence", "residency"],
  ["urgent", "segera", "desperate", "must sell", "cepat", "firesale", "fire sale"], ["lrt", "mrt"],
  ["bmv", "below market", "bawah market", "bawah harga pasaran", "bawah nilai"],
];

/** Lenggeng is in Negeri Sembilan, but its homes are often advertised as Semenyih. NAPIC records these projects there. */
const IN_LENGGENG = /\blenggeng\b|\btasik senangin\b|\btaman arowana\b(?=.*\bsemenyih\b)|\bsemenyih (?:south|selatan)\b/;

/** Well-known areas and their state. `null` where the name spans two states. */
export const AREAS: Record<string, string | null> = {
  ...of("Kuala Lumpur", "Wangsa Maju|Setapak|Setiawangsa|Keramat|Sentul|Segambut|Kepong|Jinjang|Bukit Jalil|Sri Petaling|Sungai Besi|Salak Selatan|Bandar Tasik Selatan|Desa Petaling|Bangsar South|Bangsar|Brickfields|KL Sentral|Mont Kiara|Seri Hartamas|Damansara Heights|Taman Tun Dr Ismail|Bukit Bintang|KLCC|Kampung Baru|Titiwangsa|Pudu|Taman Desa|Old Klang Road|Taman Melawati|Desa Pandan|Maluri|Jalan Ipoh|Dutamas|Solaris Dutamas|Kerinchi|Pantai Dalam|Seputeh|Bandar Sri Permaisuri|Desa ParkCity|Batu Caves Selatan"),
  ...of("Selangor", "Petaling Jaya|Subang Jaya|Shah Alam|Klang|Port Klang|Kajang|Semenyih|Bangi|Bandar Baru Bangi|Puchong|Seri Kembangan|Cyberjaya|Rawang|Selayang|Gombak|Batu Caves|Sungai Buloh|Kota Damansara|Ara Damansara|Mutiara Damansara|Bandar Utama|Bandar Sunway|USJ|Setia Alam|Puncak Alam|Kuala Selangor|Banting|Sepang|Dengkil|Salak Tinggi|Hulu Langat|Sungai Long|Balakong|Bandar Mahkota Cheras|Ulu Klang|Pandan Indah|Kapar|Meru|Bukit Raja|Glenmarie|Bandar Kinrara|Serdang|Beranang|Kota Kemuning|Telok Panglima Garang|Kelana Jaya|Bukit Beruntung|Bandar Saujana Putra|Bandar Tun Hussein Onn|Ukay Perdana|Serendah|Batang Kali|Kuala Kubu Bharu|Sabak Bernam|Jenjarom"),
  ...of("Negeri Sembilan", "Seremban|Seremban 2|Nilai|Port Dickson|Senawang|Mantin|Lukut|Rembau|Tampin|Bahau|Kuala Pilah|Jelebu|Labu|Pajam|Lenggeng|Rasah|Sendayan|Bandar Sri Sendayan"),
  Putrajaya: "Putrajaya", Cheras: null, Ampang: null, Damansara: null, "Bukit Indah Ampang": "Selangor",
};
function of(state: string, names: string) {
  return Object.fromEntries(names.split("|").map((n) => [n, state]));
}

const UNIT = "(k|ribu|rb|million|mil|mill|m|juta|jt)";
const NUM = `(?:rm|myr)?\\s*(\\d+(?:\\.\\d+)?)\\s*${UNIT}?`;
const SQFT = "(?:sq\\.? ?ft|sqft|sqf|sft|sf|square feet|kaki persegi|kps|sq\\.? ?feet|ft2)";
const BELOW = "(?:below|under|bawah|max(?:imum)?|maksimum|kurang|less|budget|bajet|up to|sampai|hingga|tidak lebih|tak lebih|<=?)";
const ABOVE = "(?:above|over|atas|min(?:imum)?|lebih|more|from|dari|mulai|at least|sekurangnya|>=?)";
const THAN = "(?:\\s*(?:than|dari|daripada|of|harga|rm))*\\s*";
const TO = "\\s*(?:-|–|to|hingga|sampai|and|dan|ke)\\s*";

const money = (n: string, unit?: string) =>
  Math.round(Number(n) * (!unit ? 1 : /^(k|ribu|rb)$/.test(unit) ? 1_000 : 1_000_000) * 100) / 100;

const clean = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[’‘`]/g, "'")
  .replace(/(\d),(?=\d{3}(?!\d))/g, "$1").replace(/[×✕*]/g, "x");

const compiled = new Map<string, RegExp>();
let forms: { name: string; spelled: string[] }[] | undefined;
/** Each known area with its spellings, worked out once because imports read thousands of listings. */
const areaForms = () => (forms ??= Object.keys(AREAS).map((name) => {
  const low = clean(name);
  return { name, spelled: (SAME.find((g) => g[0] === low)?.filter((w) => w.length > 3) ?? [low]).map((w) => ` ${w} `) };
}));

class Scanner {
  text: string;
  constructor(s: string) { this.text = ` ${clean(s).replace(/\s+/g, " ")} `; }
  /** Finds a phrase, removes it so nothing else can claim it, and returns the match. */
  take(re: RegExp | string): RegExpExecArray | null {
    let r = re instanceof RegExp ? re : compiled.get(re);
    if (!r) { r = new RegExp(re as string); compiled.set(re as string, r); }
    const m = r.exec(this.text);
    if (m) this.text = `${this.text.slice(0, m.index)} | ${this.text.slice(m.index + m[0].length)}`;
    return m;
  }
}

type Facts = {
  bedrooms?: number; bathrooms?: number; parking?: number; storeys?: number; tenure?: string; bumi_status?: string; title_type?: string;
  furnishing?: string; lot_position?: string; renovation?: string; coa_status?: string; ad_permission?: string; categories: string[];
};

/** Facts written the same way in a search and in a listing. */
function readFacts(s: Scanner): Facts {
  const f: Facts = { categories: [] };
  const first = <T>(list: [RegExp, T][]) => { for (const [re, v] of list) if (s.take(re)) return v; return undefined; };
  let m = s.take(/\b(\d{1,2})(?:\s*\+\s*\d)?\s*r\s*(\d{1,2})(?:\s*\+\s*\d)?\s*b(?:\s*(\d)\s*cp?)?\b/);
  if (m) { f.bedrooms = +m[1]; f.bathrooms = +m[2]; if (m[3]) f.parking = +m[3]; }
  m = s.take(/\b(\d{1,2})(?:\s*\+\s*\d)?\s*(?:bilik (?:air|mandi)|bath ?(?:rooms?)?s?|tandas|toilets?)\b/) ?? s.take(/\b(?:bilik (?:air|mandi)|bath ?rooms?|tandas|toilets?)\s*[:=-]\s*(\d{1,2})\b/);
  if (m) f.bathrooms ??= +m[1];
  m = s.take(/\b(\d{1,2})(?:\s*\+\s*\d)?\s*(?:bilik(?: tidur)?|bed ?(?:rooms?)?s?|br|rooms?)\b/) ?? s.take(/\b(?:bilik(?: tidur)?|bed ?rooms?|rooms?)\s*[:=-]\s*(\d{1,2})\b/);
  if (m) f.bedrooms ??= +m[1];
  m = s.take(/\b(\d{1,2})\s*(?:car ?parks?|parkings?|cp|parkir|car porch)\b/) ?? s.take(/\b(?:car ?parks?|parkings?|parkir)\s*[:=-]\s*(\d{1,2})\b/);
  if (m) f.parking ??= +m[1];

  m = s.take(/\b(\d(?:\.5)?)\s*-?\s*(?:storeys?|storie?s|story|sty|tingkat)\b/);
  if (m) f.storeys = +m[1];
  f.storeys ??= first<number>([
    [/\b(single|satu|one)[ -]?(storeys?|story|tingkat)\b|\bsetingkat\b|\bss(?= (terrace|teres|link|house|semi|bungalow|shop))/, 1],
    [/\b(double|dua|two)[ -]?(storeys?|story|tingkat)\b|\bds[lt]?(?= (terrace|teres|link|house|semi|bungalow|shop))/, 2],
    [/\b(triple|tiga|three)[ -]?(storeys?|story|tingkat)\b/, 3]]);

  // "DST" and a bare "DS" mean a terrace house, unless another type is named
  let short = false;
  if (f.storeys === undefined && (m = s.take(/\b(?:([sdt])s[tl]|ds)\b/))) { f.storeys = { s: 1, d: 2, t: 3 }[m[1] ?? "d"]; short = true; }

  // "No COA required" is about paperwork: co-agency is neither refused nor agreed
  s.take(/\b(no|not|tak|tidak|x|xpayah|tak payah) ?(perlu|need|payah) (coa|co[ -]?agency)\b|\b(no|tak|tidak) (coa|co[ -]?agency)( form)? (needed|required|perlu)\b/);
  f.coa_status = first([
    [/\b(no|not|tak boleh|tidak boleh|tiada|xboleh|x) (coa|co[ -]?(agency|agent|broke?)|co[ -]?agenc(y|ies))\b/, "No COA"],
    [/\b(boleh |can |allow(ed)? |open (for |to )?)?(coa|co[ -]?agency|co[ -]?agent|co[ -]?brok(e|ing))( allowed| welcome| ok| boleh| yes)?\b/, "COA Allowed"]]);
  f.ad_permission = first([
    [/\b(no|not|do not|don't|tak boleh|tidak boleh|jangan|xboleh) (advertis\w*|ads?|iklan\w*|marketing|blast)\b/, "Not Allowed"],
    [/\b(boleh |can |allow(ed)? (to )?|ok to |free to )(advertis\w*|ads?|iklan\w*|buat iklan)\b|\b(advertis\w*|iklan) (allowed|ok|boleh|dibenarkan)\b/, "Allowed"]]);
  if (/\b(free|lease) ?hold ?[(&|-]* ?open\b/.test(s.text)) f.bumi_status = "Non-Bumi Lot";
  f.tenure = first([[/\b(free ?hold|fh|(hak milik|pegangan) kekal)\b/, "Freehold"], [/\b(lease ?hold|lh|pajakan)\b/, "Leasehold"]]);
  s.take(/\b(can try|boleh try|boleh cuba) (for )?non[ -]?bumi( buyers?)?\b/);
  f.bumi_status ??= first([
    [/\b(malay reserved?|mrl|(tanah )?ri[sz]ab melayu)( land)?\b/, "Malay Reserve"],
    [/\b(non[ -]?bumi(putera?)?|bukan bumi(putera)?|open title)( lot| unit)?\b/, "Non-Bumi Lot"], [/\bbumi(putera?)?( lot| unit| only)?\b/, "Bumi Lot"]]);
  f.title_type = first([[/\b(strata title|geran strata|hakmilik strata|strata)\b/, "Strata Title"], [/\b(individual title|geran individu)\b/, "Individual Title"], [/\b(master title|geran induk)\b/, "Master Title"]]);
  f.furnishing = first([
    [/\b(un ?furnish\w*|uf|tanpa perabot|not furnished)\b/, "Unfurnished"],
    [/\b((part(ly|ially|ial)?|semi|separa)[ -]?(furnish\w*|perabot|berperabot)|pf)\b/, "Partially Furnished"],
    [/\b(full(y)?[ -]?furnish\w*|ff|furnished|perabot penuh|lengkap perabot|berperabot)\b/, "Fully Furnished"]]);
  f.lot_position = first([[/\b(corner( lot| unit)?|lot (tepi|sudut|corner)|sudut)\b/, "Corner Lot"], [/\b(end ?lot|lot hujung|end unit)\b/, "End Lot"], [/\b(intermediate( lot| unit)?|inter lot|lot tengah)\b/, "Intermediate"]]);
  f.renovation = first([
    [/\b(original condition|(not|un|belum|tak)[ -]?reno\w*|kondisi asal)\b/, "Original"], [/\b(part(ly|ially|ial)?|separa|slightly|semi)[ -]?reno\w*\b/, "Partially Renovated"],
    [/\b((fully |full |nicely |newly )?reno(vated|vate|vation)?|(di)?ubah ?suai)\b/, "Renovated"]]);
  for (const [re, cats] of CATEGORY_WORDS) if (s.take(re)) f.categories.push(...cats.filter((c) => !f.categories.includes(c)));
  if (short && !f.categories.length) f.categories.push(...TERRACES);
  return f;
}

// ---------------------------------------------------------------- search
export type SearchIntent = {
  filters: {
    txn?: "For Sale" | "For Rent"; category?: string[]; price_min?: number; price_max?: number; size_min?: number; size_max?: number;
    built_up_sqft_min?: number; built_up_sqft_max?: number; land_sqft_min?: number; land_sqft_max?: number;
    bedrooms_min?: number; bedrooms_max?: number; bathrooms_min?: number; storeys_min?: number; storeys_max?: number;
    tenure?: string[]; title_type?: string[]; bumi_status?: string[]; furnishing?: string[]; lot_position?: string[]; renovation?: string[];
    coa_status?: string[]; ad_permission?: string[]; owner_direct?: boolean; bmv_min?: number; sort?: string;
  };
  /** Each entry is one word or place with its other spellings; every entry must match. */
  terms: string[][];
  places: string[][];
  /** Plain-language summary of how the search was read. */
  understood: string[];
};

const STOP = new Set(("di in at on near dekat area kawasan sekitar around nak mau mahu cari carikan looking look find search want need for untuk the a an dan and or atau yang with dengan " +
  "ada have rumah house houses home homes unit units property properties hartanah listing listings boleh can harga price rm sebuah beli buy buyer client please ada tak sahaja only lot sqft " +
  "bilik room rooms than dari daripada to ke is ini that all semua").split(" "));
const rm = (n: number) => `RM${n.toLocaleString("en-MY")}`;

export function parseSearch(q: string, aliases: { alias: string; meaning: string }[] = []): SearchIntent {
  const s = new Scanner(clean(q.slice(0, 200)).replace(/[;,"()|]/g, " "));
  const f: SearchIntent["filters"] = {};
  const out: SearchIntent = { filters: f, terms: [], places: [], understood: [] };
  const say = (t: string) => out.understood.push(t);

  // The owner's own shorthand comes first and is searched as written
  for (const a of [...aliases].sort((x, y) => y.alias.length - x.alias.length))
    if (s.take(`(?<![\\w])${escapeRe(a.alias)}(?![\\w])`)) { out.terms.push([a.meaning.toLowerCase(), a.alias]); say(a.meaning); }

  // "BMV 20%", "20% below market". Without a number, BMV stays a word to look for in the advertisement.
  const market = "(?:bmv|(?:below|bawah)\\s+(?:market(?:\\s+(?:value|price))?|harga pasaran|nilai pasaran))", pc = "(\\d{1,2}(?:\\.\\d+)?)\\s*(?:%|percent|peratus)";
  const off = s.take(`\\b${market}\\s*(?:at least|min(?:imum)?|sekurang-kurangnya|>=?)?\\s*${pc}\\+?`) ?? s.take(`(?:(?:at least|min(?:imum)?|sekurang-kurangnya)\\s+)?\\b${pc}\\+?\\s*${market}\\b`);
  if (off) { f.bmv_min = +off[1]; say(`At least ${off[1]}% below completed sales`); }

  // Sizes
  const sized = `(?:\\s*(built[ -]?up|bu|land(?: area| size)?|la|tanah))?`;
  let m = s.take(`${NUM}${TO}${NUM}\\s*${SQFT}\\b${sized}`);
  const size = (lo: number | undefined, hi: number | undefined, word?: string) => {
    const k = !word ? "size" : /^(built|bu)/.test(word) ? "built_up_sqft" : "land_sqft";
    if (lo) f[`${k}_min`] = lo;
    if (hi) f[`${k}_max`] = hi;
    const what = k === "size" ? "Size" : k === "land_sqft" ? "Land" : "Built-up";
    const n = (v: number) => v.toLocaleString("en-MY");
    say(lo && hi ? `${what} ${n(lo)} to ${n(hi)} sqft` : lo ? `${what} from ${n(lo)} sqft` : `${what} up to ${n(hi!)} sqft`);
  };
  if (m) size(money(m[1], m[2]), money(m[3], m[4]), m[5]);
  else if ((m = s.take(`${BELOW}${THAN}${NUM}\\s*${SQFT}\\b${sized}`))) size(undefined, money(m[1], m[2]), m[3]);
  else if ((m = s.take(`${ABOVE}${THAN}${NUM}\\s*${SQFT}\\b${sized}`))) size(money(m[1], m[2]), undefined, m[3]);
  else if ((m = s.take(`${NUM}\\s*${SQFT}\\b${sized}`))) { const n = money(m[1], m[2]); size(Math.round(n * 0.85), Math.round(n * 1.15), m[3]); }
  else if ((m = s.take(/\b(\d+(?:\.\d+)?)\s*(?:acres?|ekar)\b/))) { const n = +m[1] * 43560; size(Math.round(n * 0.85), Math.round(n * 1.15), "land"); }

  const x = readFacts(s);

  // Rent or sale
  if (s.take(/\b(for rent|to let|rent(al)?s?|(di)?sewa(an)?|wtr)\b/)) f.txn = "For Rent";
  else if (s.take(/\b(for sale|sale|sell|selling|(di)?jual(an)?|wts|subsale)\b/)) f.txn = "For Sale";

  // Price. "bawah 500" means RM500,000 unless the search is about rent.
  const price = (n: string, unit?: string) => { const v = money(n, unit); return !unit && v >= 100 && v < 1000 && f.txn !== "For Rent" ? v * 1000 : v; };
  if ((m = s.take(`(?:between |antara )?\\b${NUM}${TO}${NUM}\\b(?!\\s*(?:x|\\d))`)) && (m[2] || m[4] || +m[3] >= 300)) {
    // "500-700k" shares the unit
    f.price_min = price(m[1], m[2] ?? (+m[1] < 1000 ? m[4] : undefined)); f.price_max = price(m[3], m[4]);
  } else {
    if ((m = s.take(`${BELOW}${THAN}${NUM}(?![\\w.])`))) f.price_max = price(m[1], m[2]);
    if ((m = s.take(`${ABOVE}${THAN}${NUM}(?![\\w.])`))) f.price_min = price(m[1], m[2]);
    if (f.price_max === undefined && f.price_min === undefined && ((m = s.take(`\\b(?:rm\\s*)?(\\d+(?:\\.\\d+)?)\\s*${UNIT}\\b`)) || (m = s.take(/\brm\s*(\d+(?:\.\d+)?)()\b/)) || (m = s.take(/\b(\d{5,8})()\b/))))
      f.price_max = price(m[1], m[2] || undefined);
  }
  // Nobody sells a house for RM2,000 or rents one for RM500,000
  const top = f.price_max ?? f.price_min;
  if (top !== undefined && !f.txn) f.txn = top < 20_000 ? "For Rent" : "For Sale";
  if (f.txn) say(f.txn);
  const per = f.txn === "For Rent" ? " a month" : "";
  if (f.price_min !== undefined && f.price_max !== undefined) say(`${rm(f.price_min)} to ${rm(f.price_max)}${per}`);
  else if (f.price_max !== undefined) say(`Up to ${rm(f.price_max)}${per}`);
  else if (f.price_min !== undefined) say(`From ${rm(f.price_min)}${per}`);

  if (x.categories.length) { f.category = x.categories; say(groupName(x.categories)); }
  if (x.bedrooms !== undefined) { f.bedrooms_min = f.bedrooms_max = x.bedrooms; say(`${x.bedrooms} bedrooms`); }
  if (x.bathrooms !== undefined) { f.bathrooms_min = x.bathrooms; say(`${x.bathrooms}+ bathrooms`); }
  if (x.storeys !== undefined) { f.storeys_min = Math.floor(x.storeys); f.storeys_max = x.storeys === Math.floor(x.storeys) ? x.storeys + 0.5 : x.storeys; say(`${x.storeys} storey`); }
  for (const k of ["tenure", "bumi_status", "title_type", "furnishing", "lot_position", "coa_status"] as const) if (x[k]) { f[k] = [x[k]]; say(x[k]); }
  if (x.renovation) { f.renovation = x.renovation === "Renovated" ? ["Renovated", "Partially Renovated"] : [x.renovation]; say(x.renovation); }
  const advert = x.ad_permission ?? (s.take(/\b(advertis\w*|iklan\w*)\b/) ? "Allowed" : undefined);
  if (advert) { f.ad_permission = [advert]; say(advert === "Allowed" ? "Advertising allowed" : "Advertising not allowed"); }
  if (s.take(/\b(direct owner|owner direct|owner|pemilik|tuan rumah)\b/)) { f.owner_direct = true; say("Direct owner"); }
  if (s.take(/\b(murah|cheap(est)?|termurah|lowest price)\b/)) { f.sort = "price_asc"; say("Cheapest first"); }

  for (const [re, state] of STATE_WORDS) if (s.take(re)) { out.places.push([state.toLowerCase()]); say(state); }

  // Known places and words with more than one spelling
  for (const group of SAME)
    for (const w of [...group].sort((a, b) => b.length - a.length))
      if (s.take(`(?<![\\w'])${escapeRe(w)}(?![\\w'])`)) { out.terms.push(group); say(titleCase(group[0])); break; }

  for (const w of s.text.split(/[^a-z0-9'.&/-]+/)) {
    const t = w.replace(/^[-'./&]+|[-'./&]+$/g, "");
    if (!t || STOP.has(t) || (t.length < 2 && !/\d/.test(t)) || out.terms.some((a) => a.includes(t))) continue;
    out.terms.push([t]);
    say(`“${t}”`);
  }
  out.terms = out.terms.slice(0, 8);
  return out;
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const titleCase = (s: string) => (s.length <= 3 ? s.toUpperCase() : s.replace(/(^|\s)\w/g, (c) => c.toUpperCase()));
function groupName(c: string[]) {
  const same = (l: string[]) => l.length === c.length && l.every((v) => c.includes(v));
  return same(TERRACES) ? "Terrace house" : same(LANDED) ? "Landed" : same(HIGHRISE) ? "High-rise" : same(LANDS) ? "Land" : c.join(" or ");
}

// ---------------------------------------------------------------- pasted listing
// A line that only gives the unit's status, usually on top: "BOOKED", "UNIT NOT AVAILABLE", "HOLD FOR SALE"
const STATUS_LINE = /^\W*(?:unit\s+|status\s*:\s*)?(?:(?:already |has been |dah |sudah |fully )?(booked|reserved|sold(?: out)?|rented(?: out)?|terjual|disewa|tempahan)|(on hold|hold(?: for (?:sale|rent))?)|(not available|tak available|tidak available|no longer available|off market)|(re-?open(?:ed)?|available again))\W*$/i;
// The same with a cross after it, or with who took it: "SOLD XXX", "BOOKED ❌❌❌ LOAN APPROVED", "BOOKED BY OTHER AGENT", "OWNER HOLD SALE"
const CROSSED = /^\W*(?:unit\s+|owner\s+(?:inform(?:ed)?\s+)?)?(?:(booked|reserved|sold(?: out)?|rented(?: out)?|terjual|disewa)|(hold(?:\s+(?:for\s+)?(?:sales?|rent|jualan|penjualan))?)|(not available|tak available|tidak available|no longer available))\b(?:[^\n]{0,45}?(?:[❌⛔✖❎🚫]|\bx{2,}\b)|(?<=booked|sold|reserved)\s+(?:by|dengan)\s+(?:an?)?other)/iu;
const HELD = /^\W*(?:owner\s+hold(?:\s+(?:for\s+)?(?:sales?|rent|jualan|penjualan))?|hold\s+for\s+(?:sale|rent)\s+until\b.*)\W*$/i;
function readStatus(l: string) {
  if (HELD.test(l)) return "Reserved";
  const m = STATUS_LINE.exec(l) ?? CROSSED.exec(l);
  if (!m) return undefined;
  if (m[4]) return "Recheck Required"; // open again, but only the agent can say it still is
  if (m[3]) return "Withdrawn";
  return /^(sold|terjual)/i.test(m[1] ?? "") ? "Sold" : /^(rented|disewa)/i.test(m[1] ?? "") ? "Rented" : "Reserved";
}

/** "Price reduced from RM330k to RM320k", "Turun harga 470k ke 425k" */
const CUT = /\b(?:turun|diturunkan|reduc\w*|revis\w*|drop\w*|slash\w*)\b[^\n]*?\d[\d.,]*\s*(?:k|ribu|million|mil|juta|m)?\s*(?:to|ke|kepada|jadi|menjadi|now|sekarang|-|–)\s*(?:rm\s*)?\d/i;
/** "RM 1,650,000 ➡️ RM 1,450,000" is one price that was revised. Only the lowest stays, so it is what everything after this reads. */
export function lowestOfRevised(l: string) {
  const cut = CUT.test(l);
  if (!(cut ? /\brm\s*\d|\d\s*(?:k|ribu|mil\w*|juta)\b/i : /\brm\s*\d/i).test(l) || !(cut || /➡|→|⏩|⇒|->|=>/.test(l)) || /sq\.?\s*f|\bsf\b/i.test(l)) return l;
  const found = [...l.matchAll(/(?:\brm\s*)?(?<![\d.,])(\d[\d,]*(?:\.\d+)?)\s*(k|ribu|million|mil|juta|m)?(?![\w])/gi)].map((m) => ({ m, value: Number(m[1].replace(/,(\d{3})0\b/g, ",$1").replace(/,/g, "")) * (!m[2] ? 1 : /^(k|ribu)$/i.test(m[2]) ? 1000 : 1e6), unit: m[2] }));
  if (found.length < 2) return l;
  // "RM 530 ➡️ RM 525K" leaves the K out once; "1,850,0000" above has a zero too many
  const most = Math.max(...found.map((f) => f.value)), all = found.map((f) => ({ ...f, value: !f.unit && f.value < 1000 && most >= 20_000 ? f.value * 1000 : f.value }));
  const real = all.filter((f) => f.value >= Math.max(...all.map((x) => x.value)) * 0.4), low = real.reduce((a, b) => (b.value < a.value ? b : a));
  const first = all[0].m, last = all[all.length - 1].m;
  // "From" would make the new price read as a starting price
  const before = cut ? l.slice(0, first.index).replace(/\b(?:from|dari(?:pada)?)\s*:?\s*$/i, "") : l.slice(0, first.index);
  return `${before}RM ${low.value}${l.slice(last.index + last[0].length)}`;
}

const onTop = (text: string) => text.normalize("NFKC").split("\n").map((l) => l.trim()).filter((l) => /[\p{L}\p{N}]/u.test(l)).slice(0, 8);
/** What a message says about the unit on top, whether or not the rest of it can be read as a listing. */
export const topStatus = (text: string) => onTop(text).map(readStatus).find(Boolean);
/** Booked, as against only held ("HOLD FOR SALE"). On the owner's own channel a booked unit counts as sold. */
export const saysBooked = (text: string) => { const l = onTop(text).find((x) => readStatus(x)); return Boolean(l) && readStatus(l!) === "Reserved" && /\b(booked|reserved|tempahan)\b/i.test(l!); };

// Words that praise or describe any unit. A line made only of these is not a property's name.
const PRAISE = new Set(("paling guys guy gais korang bossku tuan puan semua cheap cheapest chepeast cheapeast murah termurah flexible fleixble flexi low zero deposit term terms unit units full fully loan renovated reno renovation refurbish refurbished refurbishment " +
  "extend extended newly new superb super good great best nice beautiful cantik city lake pool hill view views open facing freehold leasehold corner cornerlot lot endlot end intermediate spacious land area size huge big large wide " +
  "backyard house rumah investment invest rental return returns roi yield for below market value price bmv mv urgent sale sell must hot deal listing move in condition guarded gated high ceiling extra only this ground floor level top " +
  "vacant tenanted basic limited last ready to stay own owner direct and with bumi non strata title well maintained kitchen partially furnished ft sqft x " +
  "turun diturunkan harga reduced reduce reduction revised revise drop dropped slashed from to ke rm k nego negotiable available availability baru wts subsale dijual jual untuk dah sudah lawa masih ada open booking").split(" "));
const TYPE_WORDS = /\b(storeys?|storie?s|story|sty|single|double|triple|link(ed)?|houses?|terraced?|teres|teras|semi|d|detached|bungalows?|apartments?|condo(minium)?s?|flats?|town ?house|shop ?lots?|rumah)\b/gi;
const isPraise = (l: string) => /^\W*(?:www\.|[a-z]+\.(?:my|me|com)\/)/i.test(l) || /^\W*(walking|walk|near|nearby|dekat|berdekatan|jalan kaki|\d+ ?(min|minutes?|km|m)\b)/i.test(l)
  || (l.toLowerCase().match(/[a-z]+/g) ?? []).every((w) => PRAISE.has(w));
const isDetail = (l: string) => /^\W*((rm|myr)\s*\d|\d[\d,.]*\s*(k|mil|juta|sq|sf)\b|\d+\s*(bed|bath|bilik|room|car ?park)|(contact|call|hubungi|whatsapp|pm)\b)|^\W*(asking|price|harga|location|lokasi|area|size|land|tenure|type|build?t)\b.*[:=]/i.test(l);

/** `head` is what comes before the details. `own` leaves out what is only nearby: amenities, access and facilities. */
function sections(lines: string[]) {
  const away = /^\W*(near ?by|amenit|acces+[ai]?b|acces+(es)?\b|easy access|kemudahan|akses|facilit|fasiliti|transport|strategic|kelebihan|berdekatan|connectivity|neighbou?rhood|surround)/i;
  const back = /^\W*((property|unit|house|listing|other|floor)\s+)?(details?|butiran|description|specifications?)\b|^\W*(asking|selling|price|harga|contact|call|hubungi|renovations?)\b/i;
  const head: string[] = [], own: string[] = [];
  let inHead = true, isAway = false;
  for (const l of lines) {
    if (away.test(l)) { inHead = false; if (/:\s*\S/.test(l)) continue; isAway = true; }
    else if (back.test(l)) { isAway = false; if (/^\W*((property|unit|house|listing)\s+)?(details?|butiran|description|specifications?)\b/i.test(l)) inHead = false; }
    if (inHead) head.push(l);
    if (!isAway) own.push(l);
  }
  return { head, own };
}

/** Known areas in a text, in the order they are named. "Bangsar South" also contains "Bangsar": the longer name is kept. */
function areasIn(raw: string) {
  const low = ` ${clean(raw).replace(/[^a-z0-9']+/g, " ")} `.replace(/ (sg|bdr|bkt|kg|tmn)(?= )/g, (_, w: string) => ` ${{ sg: "sungai", bdr: "bandar", bkt: "bukit", kg: "kampung", tmn: "taman" }[w]}`);
  const found = areaForms().map((a) => ({ name: a.name, at: Math.min(...a.spelled.map((w) => low.indexOf(w)).map((i) => (i < 0 ? Infinity : i))) }))
    .filter((a) => a.at < Infinity)
    // "Taman Desa" in Kuala Lumpur, not the start of a longer name such as "Taman Desa Serdang"
    .filter((a) => a.name !== "Taman Desa" || / taman desa (?=$|\d|(kl|kuala|old|jalan|jln|off|near|for|rm|condo\w*|apartment|terrace)\b)/.test(low))
    .filter((a) => a.name !== "Bandar Sunway" || !/ sunway semenyih /.test(low));
  return found.filter((a) => !found.some((b) => b !== a && b.name.toLowerCase().includes(a.name.toLowerCase()))).sort((a, b) => a.at - b.at).map((a) => a.name);
}

export type ListingDraft = { fields: Record<string, string>; review: string[] };

/** Fills what the text states. Anything absent stays blank; anything unclear is listed for review. */
export function parseListing(raw: string): ListingDraft {
  const fields: Record<string, string> = {};
  const review: string[] = [];
  const set = (k: string, v: string | number | undefined | null) => { if (v !== undefined && v !== null && v !== "" && !fields[k]) fields[k] = String(v); };
  const text = raw.slice(0, 8000).trim();
  set("description", text);

  // Links, contact and phone numbers go first so their digits are not read as prices
  const urls = text.match(/https?:\/\/[^\s)>\]]+/gi) ?? [];
  for (const u of urls) {
    if (/\/\/(t\.me|telegram\.me)\//i.test(u)) set("source_url", u);
    else if (/maps\.app\.goo|google\.[a-z.]+\/maps|goo\.gl\/maps|waze/i.test(u)) set("maps_url", u);
    else if (/youtu|tiktok|vimeo/i.test(u)) set("video_url", u);
  }
  const phoneRe = /(?:\+?6)?01\d[\s-]?\d{3,4}[\s-]?\d{4}\b/g;
  const wa = urls.map((u) => /wa(?:sap)?\.me\/\+?(\d{9,13})|phone=\+?(\d{9,13})/i.exec(u)).find(Boolean);
  const phones = [...new Set((text.replace(/https?:\S+/g, " ").match(phoneRe) ?? []).map((p) => p.trim()))];
  set("agent_phone", phones[0] ?? (wa && (wa[1] ?? wa[2])));
  if (phones.length > 1) review.push(`${phones.length} phone numbers found. The first one was used.`);
  set("agent_ren", /\b(?:REN|PEA)\s*[:.-]?\s*(\d{4,6})\b/i.exec(text)?.[0].replace(/\s*[:.-]\s*/, " ").toUpperCase());
  set("agent_name", /(?:^|\n)[^\S\n]*(?:\W*\s*)(?:contact|call|hubungi|agent|ejen|negotiator|pm|whatsapp)\s*(?:person|agent|me)?\s*[:\-–]?\s*([A-Za-z][A-Za-z'@/. ]{1,40}?)\s*(?=[\d+(\n,|–-]|$)/i.exec(text)?.[1]?.trim().replace(/^(me|now|us|for.*|at|di)$/i, ""));

  const plain = text.normalize("NFKC").replace(/https?:\S+/g, " ").replace(phoneRe, " ").replace(/\b(?:REN|PEA|E|VE)\s*[:.-]?\s*\d{4,6}\b/gi, " ").replace(/[^\S\n]+/g, " ").split("\n").map(lowestOfRevised).join("\n");
  // The crosses in "SOLD ❌ …" are cleaned away below, so the status lines are found first
  const letters = (l: string) => l.replace(/[^\p{L}\p{N}\s.,:;/&()'+\-–%@×x*]/gu, " ").replace(/\s+/g, " ").trim();
  const lines = plain.split("\n").map(letters).filter(Boolean), statuses = new Set(plain.split("\n").filter(readStatus).map(letters));
  const labelled = (re: string) => lines.map((l) => new RegExp(`^(?:${re})\\s*[:\\-–]\\s*(.{2,120})$`, "i").exec(l)?.[1]?.trim()).find(Boolean);

  const { head, own } = sections(lines);
  const usable = lines.filter((l) => /[a-z]{3}/i.test(l) && !/^\W*(for sale|for rent|untuk (dijual|disewa)|wts|wtr|new listing|hot (deal|listing)|sale|rent|sub ?-?sale|((bank|rumah|unit|hartanah|property|properti|public|court|for|untuk) ){0,2}(lelong|auction)( (bank|murah|unit|property|list|sale|awam))?)\W*$/i.test(l));
  // "BOOKED", "CHEAPEST UNIT" or "FLEXIBLE DEPOSIT" on top is the advertisement talking, not the property's name
  let heading = usable.find((l) => head.includes(l) && !statuses.has(l) && !isPraise(l) && !isDetail(l)) ?? usable.find((l) => !statuses.has(l)) ?? usable[0] ?? "";
  const after = lines[lines.indexOf(heading) + 1];
  const wraps = after && head.includes(after) && !statuses.has(after) && !isPraise(after) && !isDetail(after);
  if (wraps && !heading.replace(TYPE_WORDS, " ").match(/[a-z]{2}/i)) heading = `${heading.replace(/[\s,.]+$/, "")}, ${after}`;
  if (wraps && /\bkuala$/i.test(heading) && /^lumpur\b/i.test(after)) heading += ` ${after}`;
  const place1 = wraps && !heading.endsWith(after) ? `${heading}, ${after}` : heading;
  set("availability", topStatus(plain));
  set("title", (labelled("title|tajuk") ?? heading).replace(/^[\s.,:;()\-–*]+|[\s.,:;(\-–*]+$/g, "").slice(0, 200));
  set("project_name", labelled("project(?: name)?|projek|nama projek|building|property(?: name)?|development"));
  set("full_address", labelled("(?:full )?address|alamat"));

  // Money, line by line so each amount keeps its label
  const s = new Scanner(lines.join(" ; "));
  const amount = `(?:rm|myr)?\\s*(\\d+(?:\\.\\d+)?)\\s*${UNIT}?(?![\\w.]|\\s*(?:${SQFT}|x\\s*\\d))`;
  const label = "\\s*(?:fees?|price)?\\s*[:=\\-–@]?\\s*(?:about |around |approx\\.? |dalam )?";
  const pick = (words: string) => { const m = s.take(`\\b(?:${words})${label}${amount}`); return m ? money(m[1], m[2]) : undefined; };
  const maintenance = pick("maintenance(?: fees?)?|maint\\.?(?: fees?)?|service charge|penyelenggaraan|mf");
  if (maintenance && maintenance < 20_000) set("maintenance_fee", maintenance);
  const mv = pick("market value|bank value|valuation|nilai (?:pasaran|bank|market)|market price|harga pasaran|mv|bv");
  if (mv && mv >= 20_000) set("advertised_market_value", mv);
  while (s.take(`\\b(?:deposit|booking|installments?|instalments?|ansuran|monthly|bulanan|loan|rebate|cash ?back|legal fees?|utility|comm(?:ission)?|komisen|save|jimat|psf|per sqft)${label}${amount}`));
  while (s.take(`${amount}\\s*(?:psf|per sq ?ft|/ ?sqft|below market|rebate|cash ?back|deposit|(?:solid |flat )?(?:commission|komisen))`));
  s.take(/\b(?:gated|guarded|security|sinking fund)[^;|]{0,40}?\(?\s*rm\s*\d+(?:\.\d+)?\s*(?:\/|per ?)\s*(?:months?|mths?|bulan)\b/);
  const rentWord = "(?:/|per|se|a)?\\s*(?:months?|mths?|mo|bulan|pm)\\b";
  const rentals: number[] = [], sales: number[] = [];
  let m: RegExpExecArray | null;
  while ((m = s.take(`\\b(?:rm|myr)?\\s*(\\d+(?:\\.\\d+)?)\\s*(k)?\\s*(?:/|per ?|se|a )\\s*(?:months?|mths?|mo|bulan)\\b`))) { const v = money(m[1], m[2]); if (v >= 200) rentals.push(v); }
  while ((m = s.take(`\\b(?:rental|rent|sewa(?:an)?)${label}${amount}(?:\\s*${rentWord})?`))) { const v = money(m[1], m[2]); (v < 100_000 ? rentals : sales).push(v); }
  while ((m = s.take(`\\b(?:asking|selling|sale|sell|harga(?: jual)?|price|jual|now|nett?|offer)${label}${amount}`)) || (m = s.take(`\\b(?:rm|myr)\\s*(\\d+(?:\\.\\d+)?)\\s*${UNIT}?(?![\\w.])`))
    || (m = s.take(`\\b(\\d+(?:\\.\\d+)?)\\s*(k|ribu|million|mil|juta|m)\\b(?!\\s*(?:${SQFT}|x\\s*\\d))`))) {
    const v = money(m[1], m[2]);
    if (v >= 20_000) sales.push(v); else if (v >= 200) rentals.push(v);
  }
  const uniq = (a: number[]) => [...new Set(a)];
  set("asking_price", sales[0]);
  if (uniq(sales).length > 1) review.push(`More than one price: ${uniq(sales).map(rm).join(", ")}. The first one was used.`);
  if (uniq(rentals).length > 1) review.push(`More than one rental: ${uniq(rentals).map(rm).join(", ")}. The first one was used.`);
  const saysRent = /\b(for rent|to let|untuk disewa|disewa|wtr|(sale|sell|jual) ?(\/|&|or|and|atau|dan) ?(rent|sewa|let))\b/i.test(plain), saysSale = /\b(for sale|dijual|untuk dijual|wts)\b/i.test(plain);
  // An advertisement that only says "for sale" is quoting what the tenant pays now
  const tenancy = saysSale && !saysRent && sales.length > 0 && rentals.length > 0;
  if (tenancy) review.push(`${rm(rentals[0])} a month is mentioned. It was read as the current tenancy, not an offer to rent.`);
  else set("rental_price", rentals[0]);
  set("transaction_type", tenancy ? "For Sale" : sales.length && rentals.length ? "For Sale / Rent" : rentals.length || (saysRent && !saysSale && !sales.length) ? "For Rent" : sales.length || saysSale ? "For Sale" : undefined);
  if (!tenancy && sales.length && rentals.length) review.push("Both a price and a rental were found. If the rental is only the current tenancy, change this to For Sale.");
  if (!sales.length && !rentals.length) review.push("No price found.");

  // Sizes
  const area = (words: string) => { const r = s.take(`\\b(?:${words})\\s*(?:area|size)?\\s*[:=\\-–]?\\s*(\\d+(?:\\.\\d+)?)\\s*(k)?\\s*(?:${SQFT})?(?!\\s*x|[\\w.])`); return !r ? undefined : /^\d{1,3}\.\d{3}$/.test(r[1]) && !r[2] ? Number(r[1]) * 1000 : money(r[1], r[2]); }; // "3.208 sq ft" is 3,208
  set("built_up_sqft", area("built[ -]?up|build[ -]?up|bu|b/u|keluasan binaan|luas binaan"));
  set("land_sqft", area("land|la|l/a|lot size|luas tanah|keluasan tanah|plot"));
  if ((m = s.take(/\b(\d{2,3}(?:\.\d)?)\s*(?:'|ft|kaki)?\s*x\s*(\d{2,3}(?:\.\d)?)\s*(?:'|ft\b|kaki\b)?/))) {
    set("land_dimensions", `${m[1]} x ${m[2]}`);
    if (!fields.land_sqft) { set("land_sqft", Math.round(+m[1] * +m[2])); review.push(`Land size worked out from ${m[1]} x ${m[2]} ft.`); }
  }
  if ((m = s.take(/\b(\d+(?:\.\d+)?)\s*(?:acres?|ekar)\b/))) set("land_sqft", Math.round(+m[1] * 43560));
  const loose = s.take(`\\b(\\d+(?:\\.\\d+)?)\\s*(k)?\\s*${SQFT}\\b\\s*(built[ -]?up|bu|land|la)?`);

  const x = readFacts(s);
  // The name line decides the type, then the property's own details. A shop or office nearby does not.
  const named = readFacts(new Scanner(heading));
  const kinds = /\bshop apartment/i.test(heading) ? ["Apartment"] : named.categories.length ? named.categories : readFacts(new Scanner(own.join(" ; "))).categories;
  x.storeys = named.storeys ?? x.storeys;
  if (loose) {
    const n = money(loose[1], loose[2]);
    const isLand = loose[3] ? /^la/.test(loose[3]) : kinds.length > 0 && kinds.every((c) => LANDS.includes(c));
    if (!fields[isLand ? "land_sqft" : "built_up_sqft"]) {
      set(isLand ? "land_sqft" : "built_up_sqft", n);
      if (!loose[3] && !isLand && !kinds.every((c) => HIGHRISE.includes(c))) review.push(`${n.toLocaleString("en-MY")} sqft is not labelled. It was entered as built-up.`);
    }
  }
  const isTerrace = kinds.length >= 4 && TERRACES.every((c) => kinds.includes(c));
  if (isTerrace) set("category", x.storeys === 1 ? TERRACES[1] : x.storeys && x.storeys < 3 ? TERRACES[2] : x.storeys && x.storeys < 4 ? TERRACES[3] : TERRACES[0]);
  else if (kinds.length === 1) set("category", kinds[0]);
  else if (LANDS.every((c) => kinds.includes(c)) && kinds.length === LANDS.length) set("category", "Land");
  else if (kinds.length > 1) review.push(`Property type is unclear (${kinds.slice(0, 4).join(", ")}).`);
  else review.push("Property type not found.");
  for (const k of ["bedrooms", "bathrooms", "parking", "storeys", "tenure", "bumi_status", "title_type", "furnishing", "lot_position", "renovation", "coa_status", "ad_permission"] as const) set(k, x[k]);
  set("lease_expiry", /(?:lease\w*|pajakan|expir\w*|tamat|until|till|sehingga)\D{0,25}\b(20[3-9]\d|21\d\d)\b/i.exec(plain)?.[1]);
  set("floor_level", /\b(?:floor|level|tingkat|aras)\s*[:\-]?\s*(\d{1,2}[a-z]?)\b(?!\s*(?:storey|bilik))/i.exec(plain)?.[1]);
  set("facing", /\b(?:facing|menghadap)\s*[:\-]?\s*(north ?east|north ?west|south ?east|south ?west|north|south|east|west|utara|selatan|timur|barat|open|klcc|pool)\b/i.exec(plain)?.[1]);
  if (/\b(nego(tiable|tiate)?|boleh (runding|nego))\b/i.test(plain)) set("negotiable", "Yes");
  else if (/\b(fixed price|harga tetap|non[ -]?nego\w*)\b/i.test(plain)) set("negotiable", "No");
  if (/\b(direct owner|owner direct|terus (dari|daripada) (owner|pemilik))\b/i.test(plain)) set("owner_direct", "Yes");
  set("commission", /\b(?:comm?(?:ission)?|komisen)\s*[:\-]?\s*((?:\d+(?:\.\d+)?\s*%|\d{2}\s*[:/]\s*\d{2})(?: (?:sharing|split|share))?)/i.exec(plain)?.[1]);

  // Location: a label wins, then a well-known area named in the text
  // The name line usually ends with the area, after a comma: "Vista Alam, Seksyen 14, Shah Alam"
  const inName = [place1.slice(place1.indexOf(",") + 1), place1].map(areasIn).find((a) => a.length) ?? [];
  const areas = inName.length ? inName : areasIn(own.join(" ; "));
  const place = labelled("location|lokasi|area|kawasan");
  const where = clean([place1, ...head, place ?? "", fields.full_address ?? ""].join(" ; ")), lenggeng = IN_LENGGENG.test(where) || (/\bmahkota hills\b/.test(where) && !/\bcheras\b/.test(where));
  const inPlace = lenggeng ? "Lenggeng" : place && areas.find((a) => clean(place).includes(a.toLowerCase()));
  set("area", inPlace ?? (place ? place.split(",")[0].slice(0, 120) : areas[0]));
  if (!place && !inName.length && areas.length > 1) review.push(`More than one area named: ${areas.slice(0, 5).join(", ")}. The first one was used.`);
  const statesIn = (raw: string) => { const low = ` ${clean(raw).replace(/[^a-z0-9']+/g, " ")} `; return STATE_WORDS.map(([re, st]) => ({ st, at: low.search(new RegExp(`${re.source}(?!.*${re.source})`)) })).filter((x) => x.at >= 0).sort((a, b) => b.at - a.at).map((x) => x.st); };
  const states = statesIn(plain);
  set("state", (fields.area && AREAS[fields.area]) || statesIn(place1)[0] || (states.length === 1 ? states[0] : undefined));
  if (!fields.area) review.push("Area not found.");
  else if (!fields.state) review.push("State is not stated.");

  if ((plain.match(/(?:^|\n)\s*(?:\d{1,2}[.)]|unit \d)\s+\S.*(?:rm|\dk\b)/gi) ?? []).length > 1) review.unshift("This message seems to list several properties. Paste one property at a time.");
  return { fields, review };
}

/** Every known place with its spellings; the full name comes first. */
export const PLACE_NAMES: string[][] = Object.keys(AREAS).map((n) => { const low = n.toLowerCase(); return SAME.find((g) => g[0] === low) ?? [low]; });
