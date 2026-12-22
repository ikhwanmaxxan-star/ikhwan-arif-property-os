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

const POLITE = /\b(terima kasih|thank you|thanks|tq|maaf|sorry|please|pls|tolong|saya|ya|lagi|bro|bang|tuan|puan|encik|cik|ok|okay|anymore|any more)\b/g;
const OPT_OUT = /^(stop|unsubscribe|berhenti|(tak|tidak|x|tk) (berminat|minat)|(i ?m |im )?not interested|(jangan|dont|do not|stop) (mesej|message|messaging|msg|whatsapp|contact|hubungi)( me)?)$/;
/** Only when the whole message says so. Other wordings are left to the AI, which sees the context. */
export function isOptOut(text: string) {
  const t = text.toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9]+/g, " ").replace(POLITE, " ").replace(/\s+/g, " ").trim();
  return OPT_OUT.test(t);
}

const UNIT = "k|ribu|rb|juta|jt|million|mil|m";
const value = (n: string, unit?: string) => Math.round(Number(n.replace(/,/g, "")) * (!unit ? 1 : /^(k|ribu|rb)$/i.test(unit) ? 1e3 : 1e6));
/** Every figure in a client's message, read generously: "550" may mean RM550,000. */
function figuresSaid(texts: string[]) {
  const all = new Set<number>();
  for (const m of texts.join("\n").matchAll(new RegExp(`(\\d[\\d,]*(?:\\.\\d+)?)\\s*(${UNIT})?\\b`, "gi"))) {
    const v = value(m[1], m[2]);
    all.add(v);
    if (!m[2] && v >= 100 && v < 1000) all.add(v * 1000);
  }
  return all;
}
function moneyIn(reply: string) {
  const found: number[] = [];
  for (const m of reply.matchAll(new RegExp(`(rm|myr)?\\s*(\\d[\\d,]*(?:\\.\\d+)?)\\s*(${UNIT})?\\b\\s*(ringgit)?`, "gi"))) if (m[1] || m[3] || m[4]) found.push(value(m[2], m[3]));
  return found;
}

const NOT_JUST_BEFORE = /\b(tak|tidak|x|tanpa|bukan|belum|akan|perlu|not|no|never|without|cannot|can ?['’]?t|don['’]?t|won['’]?t|will be|once|selepas|before)\b[^.!?,]{0,25}$/i;
const claims = (text: string, re: RegExp) => [...text.matchAll(re)].some((m) => !NOT_JUST_BEFORE.test(text.slice(0, m.index + m[0].search(/\S+$/))));

/** What is wrong with a reply, in words the AI can act on. Empty means it may be sent. */
export function replyProblems(reply: string, clientTexts: string[], first: boolean): string[] {
  const out: string[] = [], said = figuresSaid(clientTexts), sentences = reply.match(/[^.!?\n]+[.!?]*/g) ?? [];
  if (!reply.trim()) return ["The reply is empty."];
  if ((reply.match(/\?+/g) ?? []).length > 1) out.push("Ask only one question.");
  if (reply.length > MAX_REPLY) out.push(`Keep it under ${MAX_REPLY} characters.`);
  if (moneyIn(reply).some((v) => !said.has(v)) || [...reply.matchAll(/(\d+(?:\.\d+)?)\s*(?:%|peratus|percent)/gi)].some((m) => !said.has(value(m[1]))))
    out.push("Do not state a price, value or percentage the client did not write.");
  if (claims(reply, /\b(di)?jamin(an)?\b|\bguarante\w+|\b(pasti|confirm|sure|definitely)\b[^.!?]{0,12}\b(terjual|laku|jual|sell|sold)\b/gi)) out.push("Do not promise or guarantee anything.");
  if (claims(reply, /\b(appointment|temu ?janji|meeting|slot|consultation|konsultasi)\b[^.!?]{0,30}\b(confirmed|disahkan|ditetapkan|booked)\b/gi)
    || sentences.some((s) => !s.includes("?") && /\b(jumpa|see you)\b[^.!?]{0,12}\b(esok|lusa|tomorrow|hari ini|today|on|isnin|selasa|rabu|khamis|jumaat|sabtu|ahad)\b/i.test(s)))
    out.push("Do not confirm an appointment. Say Ikhwan will confirm it.");
  if (/\bbukan (robot|bot|ai)\b|\bnot an? (ro)?bot\b|\bnot an ai\b|\bi(['’]?m| am) (a )?(human|real person)\b|\bsaya (manusia|orang betul)\b/i.test(reply)) out.push("Never claim to be a person.");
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
