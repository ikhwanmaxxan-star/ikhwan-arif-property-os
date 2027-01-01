// Reads the owner's own Telegram channel into listings. Fixed rules, in the browser.
import { readMessage } from "./classify.ts";
import { hash, type Draft } from "./import.ts";
import { topStatus } from "./listing-text.ts";

export type OwnPost = { id: number; date: number; text: string; forwarded: boolean; /** the post this one replies to */ reply?: number; /** photos posted together */ album?: string };
export type OwnRow = { row: number; review: string; fields: Record<string, string> };

const klDay = (s: number) => new Date((s + 8 * 3600) * 1000).toISOString().slice(0, 10);
/** After a year without a word, an old post is no proof that the home is still for sale. */
const YEAR = 365 * 86400;
export const sameText = (s: string) => hash(s.trim());
export const keyOf = (username: string, id: number) => `u:https://t.me/${username.toLowerCase()}/${id}`;

/** What the first post of a conversation says now: a closed status, "open" or "deleted", and its price. */
export type Origin = { status: string; sale?: number; rent?: number };
const CLOSED = ["Sold", "Rented", "Withdrawn"];
/** On the owner's own channel a unit that is booked or on hold counts as sold. */
const own = (s: string | undefined) => (s === "Reserved" ? "Sold" : s);

/**
 * The owner's rule: the original post decides. "REOPEN" and "PRICE REDUCE" are replies to it, and the owner writes BOOKED
 * or SOLD on the original only. BOOKED and HOLD count as sold. `seen` keeps what was read, so that each post is asked for once.
 */
export async function findOrigins(posts: OwnPost[], fetch: (ids: number[]) => Promise<OwnPost[]>, seen = new Map<number, OwnPost | null>()) {
  for (const p of posts) seen.set(p.id, p);
  const get = async (ids: number[]) => {
    const want = [...new Set(ids)].filter((id) => id > 0 && !seen.has(id));
    for (let i = 0; i < want.length; i += 100) {
      const part = want.slice(i, i + 100), now = new Map((await fetch(part)).map((p) => [p.id, p]));
      for (const id of part) seen.set(id, now.get(id) ?? null);
    }
  };
  const top = new Map(posts.filter((p) => p.reply && p.text.trim()).map((p) => [p.id, p.reply!]));
  for (let more = [...top]; more.length;) {
    await get(more.map(([, id]) => id));
    more = more.flatMap(([id, at]) => { const up = seen.get(at)?.reply; if (!up || up >= at) return []; top.set(id, up); return [[id, up] as [number, number]]; });
  }
  // The words of an album stand on one of its photos, not always the one that was replied to
  const bare = [...new Set(top.values())].filter((id) => { const p = seen.get(id); return p && !p.text.trim() && p.album; });
  await get(bare.flatMap((id) => Array.from({ length: 19 }, (_, n) => id - 9 + n)));
  const out = new Map<number, Origin>();
  for (const [id, at] of top) {
    const p = seen.get(at), text = p && !p.text.trim() && p.album ? [...seen.values()].find((x) => x && x.album === p.album && x.text.trim())?.text : p?.text;
    const s = own(topStatus(text ?? ""));
    let f: Record<string, string> = {};
    try { const { drafts } = readMessage((text ?? "").slice(0, 8000), {}); if (drafts.length === 1 && !drafts[0].error) f = drafts[0].fields; } catch { /* no price to compare */ }
    out.set(id, { status: !p ? "deleted" : s && CLOSED.includes(s) ? s : "open", sale: Number(f.asking_price) || undefined, rent: Number(f.rental_price) || undefined });
  }
  return out;
}

/** The owner's rule after a revision: whichever is lowest. A figure far below the other is a slip, or another unit. */
const lowest = (own?: string, first?: number) => (own && first && first < Number(own) && first >= Number(own) * 0.4 ? String(first) : own);

/** One post as listings. On the owner's own channel "for sale" means available, until the post says booked, on hold or sold. */
export function readOwnPost(p: OwnPost, username: string, title: string, now = Date.now() / 1000, origin?: Origin): OwnRow[] {
  if (p.forwarded || !p.text.trim()) return [];
  let drafts: Draft[];
  try { drafts = readMessage(p.text.slice(0, 8000), { posted_on: klDay(p.date), source_channel: title.slice(0, 160) }).drafts; } catch { return []; }
  return drafts.flatMap((d, n) => {
    const f = d.fields;
    if (d.error || !(f.asking_price || f.rental_price) || !(f.category || f.area || f.city || f.project_name)) return [];
    const said = own(f.availability), open = !said || ["Unverified", "Recheck Required", "Available"].includes(said);
    return [{ row: p.id, review: d.review.join("\n").slice(0, 4000), fields: { ...f, ...(f.asking_price && { asking_price: lowest(f.asking_price, origin?.sale)! }), ...(f.rental_price && { rental_price: lowest(f.rental_price, origin?.rent)! }), source_key: `${keyOf(username, p.id)}${n ? `#${n + 1}` : ""}`, source_url: `https://t.me/${username}/${p.id}`,
      availability: origin && CLOSED.includes(origin.status) ? origin.status : !open ? said : origin?.status === "deleted" || now - p.date > YEAR ? "Recheck Required" : "Available", coa_status: f.coa_status ?? "Unknown" } }];
  });
}

/** Known listings by their key, with a fingerprint of the wording, the status and the price that were saved. */
export type Known = Record<string, string>;
export const postIds = (known: Known) => [...new Set(Object.keys(known).map((k) => Number(/\/(\d+)(?:#\d+)?$/.exec(k)?.[1])).filter((n) => n > 0))].sort((a, b) => b - a);
export const mark = (text: string, status: string | null, price: number | string | null | undefined) => `${sameText(text)} ${status ?? ""} ${price ? Number(price) : ""}`;
export const changed = (rows: OwnRow[], known: Known) => rows.filter((r) => known[r.fields.source_key] !== undefined && known[r.fields.source_key] !== mark(r.fields.description ?? "", r.fields.availability, r.fields.asking_price || r.fields.rental_price));

/** Photos follow their listing. This many posts after it are looked at. */
export const PHOTO_SPAN = 12;
/**
 * The first photo of a listing: on the post itself, or right below it. Any other writing in between starts something else,
 * so then there is none: a photo of another home is never used. `get` gives a post by its number.
 */
export function photoOf<T extends OwnPost & { photo?: unknown }>(id: number, get: (id: number) => T | null | undefined): T | null {
  const top = get(id);
  if (!top) return null;
  if (top.photo) return top;
  const next = Array.from({ length: PHOTO_SPAN }, (_, n) => get(id + n + 1)).filter((p): p is T => Boolean(p));
  for (const p of next) {
    const words = p.text.trim() || (p.album && next.some((x) => x.album === p.album && x.text.trim()));
    if (words || p.forwarded || p.date - top.date > 3600 || (p.reply && p.reply !== id)) return null;
    if (p.photo) return p;
  }
  return null;
}

type Read = (posts: OwnPost[]) => Promise<OwnRow[]>;
/** Posts as listings, each reply with the status of the post it answers. */
export function reader(username: string, title: string, reread: (ids: number[]) => Promise<OwnPost[]>): Read {
  const seen = new Map<number, OwnPost | null>();
  return async (posts) => {
    const origins = await findOrigins(posts, reread, seen);
    return posts.flatMap((p) => readOwnPost(p, username, title, undefined, origins.get(p.id)));
  };
}
/** Follows the channel: saved posts that were edited or deleted since, then the posts after the last one that was read. */
export async function follow({ known, readTo }: { known: Known; readTo: number }, io: {
  read: Read; reread: (ids: number[]) => Promise<OwnPost[]>; history: (before: number, after: number) => Promise<{ posts: OwnPost[]; lowest: number }>;
  save: (rows: OwnRow[], gone: number[], to: number, from: number | null) => Promise<void>;
}, say: (step: string) => void) {
  const ids = postIds(known);
  for (let i = 0; i < ids.length; i += 100) {
    say(`Checking saved posts: ${i.toLocaleString()} of ${ids.length.toLocaleString()}`);
    const part = ids.slice(i, i + 100), now = await io.reread(part), here = new Set(now.map((p) => p.id));
    if (part.length > 5 && !now.length) throw new Error("Telegram did not show any of your saved posts, so nothing was changed. Try again later.");
    const rows = changed(await io.read(now.filter((p) => p.date)), known), gone = part.filter((id) => !here.has(id));
    if (rows.length || gone.length) await io.save(rows, gone, 0, null);
  }
  if (readTo <= 0) return;
  let before = 0, top = readTo; const fresh: OwnPost[] = [];
  for (;;) {
    say("Reading new posts");
    const page = await io.history(before, readTo);
    fresh.push(...page.posts);
    if (!before) top = Math.max(top, ...page.posts.map((p) => p.id));
    if (!page.lowest || page.lowest <= readTo + 1) break;
    before = page.lowest;
  }
  await io.save((await io.read(fresh)).filter((r) => known[r.fields.source_key] === undefined), [], top, null);
}
