// Reads the JSON files that Telegram Desktop writes with "Export chat history" or "Export Telegram data".
// The files are read in the browser. Personal chats, bots and saved messages are never listed.
import { readMessage, type Kind, type Reading, type Wanted } from "./classify.ts";
import type { Draft } from "./import.ts";

type Part = string | { type?: string; text?: string; href?: string };
type RawMessage = { id: number; type?: string; date?: string; date_unixtime?: string; text?: string | Part[]; text_entities?: Part[]; forwarded_from?: string | null };
type RawChat = { id?: number; name?: string | null; type?: string; messages?: RawMessage[] };
export type ExportChat = { id: number; name: string; group: boolean; linkable: boolean; messages: RawMessage[]; from: string; to: string };
export type ExportFile = { chats: ExportChat[]; hidden: number };

const SHARED = /^(private|public)_(group|supergroup|channel)$/;
const klDay = (s: number) => new Date((s + 8 * 3600) * 1000).toISOString().slice(0, 10);
export const dayOf = (m: RawMessage) => { const s = Number(m.date_unixtime); return Number.isFinite(s) && s > 0 ? klDay(s) : /^\d{4}-\d\d-\d\d/.exec(m.date ?? "")?.[0] ?? ""; };
export const isTelegramExport = (j: unknown) => { const x = j as { messages?: unknown; chats?: { list?: unknown } } | null; return Boolean(x && typeof x === "object" && !Array.isArray(x) && (Array.isArray(x.messages) || Array.isArray(x.chats?.list))); };

export function readExport(json: unknown): ExportFile {
  if (!isTelegramExport(json)) throw new Error("This is not a Telegram Desktop export. Choose JSON as the format when you export.");
  const j = json as RawChat & { chats?: { list?: RawChat[] }; left_chats?: { list?: RawChat[] } };
  const all = Array.isArray(j.messages) ? [j as RawChat] : [...(j.chats?.list ?? []), ...(Array.isArray(j.left_chats?.list) ? j.left_chats!.list! : [])];
  const chats = all.filter((c) => SHARED.test(c.type ?? "") && Number.isSafeInteger(c.id) && Array.isArray(c.messages)).map((c): ExportChat => {
    const messages = c.messages!.filter((m) => m && m.type === "message" && Number.isSafeInteger(m.id));
    return span({ id: c.id!, name: (c.name ?? "").trim().slice(0, 160) || "Unnamed channel", group: !c.type!.endsWith("channel"), linkable: !c.type!.endsWith("_group"), messages, from: "", to: "" });
  });
  return { chats, hidden: all.length - chats.length };
}
function span(c: ExportChat): ExportChat {
  let from = "", to = "";
  for (const m of c.messages) { const d = dayOf(m); if (d) { if (!from || d < from) from = d; if (d > to) to = d; } }
  return { ...c, from, to };
}

/** Several files may hold the same channel; each message counts once. */
export function mergeChats(old: ExportChat[], more: ExportChat[]): ExportChat[] {
  const map = new Map(old.map((c) => [c.id, c]));
  for (const c of more) {
    const had = map.get(c.id);
    if (!had) { map.set(c.id, c); continue; }
    const seen = new Map(had.messages.map((m) => [m.id, m]));
    for (const m of c.messages) seen.set(m.id, m);
    map.set(c.id, span({ ...c, messages: [...seen.values()].sort((a, b) => a.id - b.id) }));
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** Plain text of a message or photo caption. A contact or map link hidden behind a word is kept. */
export function messageText(m: RawMessage): string {
  const parts = Array.isArray(m.text) ? m.text : typeof m.text === "string" && m.text ? [m.text] : Array.isArray(m.text_entities) ? m.text_entities : [];
  return parts.map((p) => (typeof p === "string" ? p : `${p?.text ?? ""}${p?.href && /wa(sap)?\.me|whatsapp|maps/i.test(p.href) ? ` ${p.href}` : ""}`)).join("").slice(0, 8000);
}

export type Skipped = { channel: string; message: number; date: string; url: string; reason: string };
export type ReadChat = {
  chat: { id: number; name: string }; messages: number; kinds: Record<Kind, number>; forwarded: number;
  listings: Draft[]; wanted: (Wanted & { url: string | null; key: string; day: string })[]; failed: Skipped[];
};
export type ReadOptions = { from?: string; to?: string; forwarded: boolean; usernames?: Record<string, string> };

const linkOf = (c: ExportChat, id: number, names?: Record<string, string>) => (!c.linkable ? null : names?.[c.id] ? `https://t.me/${names[c.id]}/${id}` : `https://t.me/c/${c.id}/${id}`);

/** Works in short steps so the page stays usable; `step` returns false to stop. */
export async function readChat(c: ExportChat, o: ReadOptions, step: (done: number) => Promise<boolean>): Promise<ReadChat | null> {
  const out: ReadChat = { chat: { id: c.id, name: c.name }, messages: 0, forwarded: 0, listings: [], wanted: [], failed: [],
    kinds: { WTS: 0, "For Rent": 0, Auction: 0, "New Project": 0, WTB: 0, "Want To Rent": 0, Irrelevant: 0 } };
  for (const [i, m] of c.messages.entries()) {
    if (i % 100 === 0 && !(await step(i))) return null;
    const day = dayOf(m);
    if ((o.from && day < o.from) || (o.to && day > o.to)) continue;
    out.messages++;
    if (m.forwarded_from && m.forwarded_from !== c.name && !o.forwarded) { out.forwarded++; continue; }
    const url = linkOf(c, m.id, o.usernames), key = url ? `u:${url.toLowerCase()}` : `tg:${c.id}/${m.id}`;
    let r: Reading;
    try { r = readMessage(messageText(m), { posted_on: day || undefined, source_channel: c.name }); }
    catch { out.failed.push({ channel: c.name, message: m.id, date: day, url: url ?? "", reason: "Could not be read" }); continue; }
    out.kinds[r.kind]++;
    r.drafts.forEach((d, n) => {
      if (d.error) { out.failed.push({ channel: c.name, message: m.id, date: day, url: url ?? "", reason: d.error }); return; }
      d.row = m.id; d.fields.source_key = `${key}${n ? `#${n + 1}` : ""}`;
      if (url) d.fields.source_url = url;
      out.listings.push(d);
    });
    r.wanted.forEach((w, n) => out.wanted.push({ ...w, url, key: `${key}${n ? `#${n + 1}` : ""}`, day }));
  }
  await step(c.messages.length);
  return out;
}
