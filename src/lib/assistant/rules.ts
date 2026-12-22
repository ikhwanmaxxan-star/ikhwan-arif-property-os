// The assistant's fixed rules: scoring, opt-outs, what may be said, and when Ikhwan is called in. Pure; the AI has no say in any of it.
import { TIMELINES } from "../constants.ts";

export type Ownership = "owner" | "family" | "agent" | "buyer" | "tenant" | "unknown";
export type Facts = {
  ownership: Ownership; name: string | null; phone: string | null; location: string | null; property_type: string | null; expected_price: number | null;
  timeline: (typeof TIMELINES)[number] | null; motivation: string | null; wants_consultation: boolean | null; preferred_time: string | null;
};
export type Signals = { opt_out: boolean; wants_human: boolean; complaint: boolean; cannot_answer: boolean };
export type Score = "Hot" | "Warm" | "Cold";

export const EMPTY_FACTS: Facts = {
  ownership: "unknown", name: null, phone: null, location: null, property_type: null, expected_price: null, timeline: null, motivation: null, wants_consultation: null, preferred_time: null,
};
export const MAX_REPLY = 600;

/** What is known stays known: "not mentioned" never erases an earlier answer. */
export function mergeFacts(old: Facts, next: Facts): Facts {
  const said = Object.fromEntries(Object.entries(next).filter(([, v]) => v !== null && v !== "unknown" && v !== ""));
  return { ...old, ...said };
}

const SOON: readonly (string | null)[] = ["Immediate", "Within 1 Month", "1-3 Months"];
const LATER: readonly (string | null)[] = ["Over 12 Months", "Just Exploring"];
export function scoreOf(f: Facts): Score | null {
  if (f.ownership !== "owner" && f.ownership !== "family") return null;
  if (LATER.includes(f.timeline)) return "Cold";
  return SOON.includes(f.timeline) && f.wants_consultation ? "Hot" : "Warm";
}

const POLITE = /\b(terima kasih|thank you|thanks|tq|maaf|sorry|please|pls|tolong|saya|ya|lagi|bro|bang|tuan|puan|encik|cik|ok|okay|anymore|any more|la|lah|dah|again)\b/g;
const OPT_OUT = /^(stop|unsubscribe|berhenti|(tak|tidak|x|tk) (berminat|minat)|(i ?m |im )?not interested|(jangan|jgn|dont|do not|stop) (mesej|message|messaging|msg|whatsapp|contact|hubungi)( me)?)$/;
/** Only when the whole message says so. Other wordings are left to the AI, which sees the context. */
export function isOptOut(text: string) {
  const t = text.toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9]+/g, " ").replace(POLITE, " ").replace(/\s+/g, " ").trim();
  return OPT_OUT.test(t);
}

const UNIT = "k|ribu|rb|juta|jt|million|mil|m";
const value = (n: string, unit?: string) => Math.round(Number(n.replace(/,/g, "")) * (!unit ? 1 : /^(k|ribu|rb)$/i.test(unit) ? 1e3 : 1e6));

const ONES = Object.fromEntries("satu dua tiga empat lima enam tujuh lapan sembilan sepuluh sebelas|one two three four five six seven eight nine ten eleven twelve".split("|").flatMap((l) => l.split(" ").map((w, i) => [w, i + 1])));
const TENS = Object.fromEntries("twenty thirty forty fifty sixty seventy eighty ninety".split(" ").map((w, i) => [w, (i + 2) * 10]));
const TIMES: Record<string, number> = { puluh: 10, ratus: 100, hundred: 100, ribu: 1e3, thousand: 1e3, juta: 1e6, million: 1e6 };
const WHOLE: Record<string, number> = { seratus: 100, seribu: 1e3, sejuta: 1e6 };
const PART: Record<string, number> = { setengah: 0.5, suku: 0.25, half: 0.5 };
const START = [ONES, TENS, WHOLE, PART].flatMap(Object.keys).join("|"), WORDS = `${START}|${Object.keys(TIMES).join("|")}`; // "550 ribu" is left for the figure rules
/** "lima ratus ribu" becomes 500000. Small counts such as "dua tingkat" stay words. */
const spelled = (text: string) => text.toLowerCase().replace(new RegExp(`\\b(?:${START})(?:[ -]+(?:(?:a|and)[ -]+)?(?:${WORDS}|belas))*\\b(?=\\s*(peratus|percent)?)`, "g"), (run, percent) => {
  let total = 0, part = 0;
  for (const w of run.split(/[ -]+/)) {
    if (w in PART) part += PART[w];
    else if (w in ONES) part += ONES[w];
    else if (w in TENS) part += TENS[w];
    else if (w === "belas") part += 10;
    else if (w in WHOLE) { if (WHOLE[w] >= 1e3) total += WHOLE[w]; else part += WHOLE[w]; }
    else if (w in TIMES) {
      if (TIMES[w] >= 1e3) { total += (part || 1) * TIMES[w]; part = 0; }
      else if (w === "puluh") { const one = part % 10; part += one * 9; } // tiga puluh: the three becomes thirty
      else part = (part || 1) * TIMES[w];
    }
  }
  return total + part >= 1000 || percent ? String(total + part) : run;
});

/** Every figure in a client's message, read generously: "550" may mean RM550,000. */
function figuresSaid(texts: string[]) {
  const all = new Set<number>();
  for (const m of spelled(texts.join("\n")).matchAll(new RegExp(`(\\d[\\d,]*(?:\\.\\d+)?)\\s*(${UNIT})?\\b`, "gi"))) {
    const v = value(m[1], m[2]);
    all.add(v);
    if (!m[2] && v >= 100 && v < 1000) all.add(v * 1000);
  }
  return all;
}
function moneyIn(reply: string) {
  const found: number[] = [];
  for (const m of reply.matchAll(new RegExp(`(rm|myr)?\\s*(\\d[\\d,]*(?:\\.\\d+)?)\\s*(${UNIT})?\\b\\s*(ringgit|sqft|sq|sf|kaki|ekar)?`, "gi"))) {
    const v = value(m[2], m[3]), size = m[4] && m[4].toLowerCase() !== "ringgit";
    // A bare figure this large is a price too, unless it is a size or a phone number
    if (m[1] || m[3] || (m[4] && !size) || (!size && !/^0|^60\d{8}/.test(m[2]) && (v >= 1e5 || (v >= 1e4 && /\d,\d{3}/.test(m[2]))))) found.push(v);
  }
  return found;
}

const NO = "tak|tidak|x|tanpa|bukan|belum|tiada|susah|sukar|mustahil|not|no|never|without|nobody|unable|cannot|can ?['’]?t|don['’]?t|won['’]?t|isn['’]?t|aren['’]?t";
const DENIED = new RegExp(`\\b(${NO})\\b[^.!?,]{0,35}$`, "i"), OPEN = new RegExp(`\\b(${NO}|akan|perlu|will be|to be|once|selepas|before)\\b[^.!?,]{0,25}$`, "i");
/** True when the pattern is there and nothing just before its last word takes it back. */
const claims = (text: string, re: RegExp, unless: RegExp) => [...text.matchAll(re)].some((m) => !unless.test(text.slice(0, m.index + m[0].search(/\S+$/))));
const statements = (text: string) => (text.match(/[^.!?\n]+[.!?]*/g) ?? []).filter((s) => !s.includes("?"));

const PROMISE = /\b(di)?jamin(an)?\b|\bguarante\w+|\bpromise\w*|(?<!\btemu )\b(ber)?janji\b(?! temu)/gi;
const SURE = /\b(pasti(kan)?|confirm|sure|surely|definitely|certainly)\b[^.!?,]{0,25}\b(terjual|laku|sold|sell)\b/gi;
const SPEED = /\b(boleh|can|will|akan)\b[^.!?,]{0,20}\b(sell|sold|jual|terjual|laku)\b[^.!?]{0,25}\b(within|in|dalam)\b[^.!?]{0,15}\b(days?|weeks?|months?|hari|minggu|bulan)\b/gi;
const BOOKED = /\b(appointment|temu ?janji|janji temu|meeting|slot|consultation|konsultasi)\b[^.!?]{0,30}\b(confirm|confirmed|disahkan|ditetapkan|booked|scheduled|set for)\b/gi;
const DAY = "esok|lusa|tomorrow|hari ini|today|tonight|malam ini|isnin|selasa|rabu|khamis|jumaat|sabtu|ahad|(?:mon|tues|wednes|thurs|fri|satur|sun)day|pukul|\\d ?(?:am|pm)";
const MEETS = new RegExp(`\\b(jumpa|bertemu|see you|meet)\\b[^.!?]{0,25}\\b(${DAY})\\b`, "i");
const FOR_IKHWAN = /\bikhwan\b[^.!?]{0,30}\b(sahkan|confirm|semak|check)\b/i;
const HUMAN = /\bbukan (robot|bot|ai)\b|\bnot an? (ro)?bot\b|\bnot an ai\b|\bi(['’]?m| am) (a )?(real )?(human|person)\b|\bsaya (manusia|orang (betul|sebenar))\b|\b(saya|i['’]?m|i am|this is|ini) ikhwan\b(?!( arif)?['’]s)/i;

/** What is wrong with a reply, in words the AI can act on. Empty means it may be sent. */
export function replyProblems(reply: string, clientTexts: string[], first: boolean): string[] {
  const out: string[] = [], said = figuresSaid(clientTexts), figures = spelled(reply), told = statements(reply);
  if (!reply.trim()) return ["The reply is empty."];
  if ((reply.match(/\?+/g) ?? []).length > 1) out.push("Ask only one question.");
  if (reply.length > MAX_REPLY) out.push(`Keep it under ${MAX_REPLY} characters.`);
  if (moneyIn(figures).some((v) => !said.has(v)) || [...figures.matchAll(/(\d+(?:\.\d+)?)\s*(?:%|peratus|percent)/gi)].some((m) => !said.has(value(m[1]))))
    out.push("Do not state a price, value or percentage the client did not write.");
  if (claims(reply, PROMISE, DENIED) || told.some((s) => claims(s, SURE, DENIED) || claims(s, SPEED, DENIED))) out.push("Do not promise or guarantee anything.");
  if (told.some((s) => claims(s, BOOKED, OPEN)) || (told.some((s) => MEETS.test(s)) && !FOR_IKHWAN.test(reply))) out.push("Do not confirm an appointment. Say Ikhwan will confirm it.");
  if (HUMAN.test(reply)) out.push("Never claim to be a person.");
  if (first && !(/\bAI\b/.test(reply) && reply.includes("35921"))) out.push("Introduce yourself as the AI assistant to Ikhwan Arif (REN 35921).");
  return out;
}

export type Step = { stop: boolean; optOut: boolean; alerts: string[] };
/** Whether the assistant goes on after this turn, and what Ikhwan is told. */
export function nextStep(before: Facts, after: Facts, s: Signals): Step {
  if (s.opt_out) return { stop: true, optOut: true, alerts: [] };
  const why: string[] = [], alerts: string[] = [];
  if (s.wants_human) why.push("Asked for you");
  if (s.complaint) why.push("Has a complaint");
  if (s.cannot_answer) why.push("Asked something the assistant cannot answer");
  if (after.ownership === "agent" || after.ownership === "buyer" || after.ownership === "tenant") why.push(`Not an owner: ${after.ownership}`);
  if (scoreOf(after) === "Hot" && scoreOf(before) !== "Hot") alerts.push("Hot lead");
  if (after.preferred_time && after.preferred_time !== before.preferred_time) alerts.push("Proposed a time to meet");
  return { stop: why.length > 0, optOut: false, alerts: [...why, ...alerts] };
}
