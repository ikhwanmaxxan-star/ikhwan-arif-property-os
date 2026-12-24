// Reads the owner's own Telegram channel into listings. Fixed rules, in the browser.
import { readMessage } from "./classify.ts";
import { hash, type Draft } from "./import.ts";

export type OwnPost = { id: number; date: number; text: string; forwarded: boolean };
export type OwnRow = { row: number; review: string; fields: Record<string, string> };

const klDay = (s: number) => new Date((s + 8 * 3600) * 1000).toISOString().slice(0, 10);
/** After a year without a word, an old post is no proof that the home is still for sale. */
const YEAR = 365 * 86400;
export const sameText = (s: string) => hash(s.trim());
export const keyOf = (username: string, id: number) => `u:https://t.me/${username.toLowerCase()}/${id}`;

/** One post as listings. On the owner's own channel "for sale" means available, until the post says booked or sold. */
export function readOwnPost(p: OwnPost, username: string, title: string, now = Date.now() / 1000): OwnRow[] {
  if (p.forwarded || !p.text.trim()) return [];
  let drafts: Draft[];
  try { drafts = readMessage(p.text.slice(0, 8000), { posted_on: klDay(p.date), source_channel: title.slice(0, 160) }).drafts; } catch { return []; }
  return drafts.flatMap((d, n) => {
    const f = d.fields;
    if (d.error || !(f.asking_price || f.rental_price) || !(f.category || f.area || f.city || f.project_name)) return [];
    const open = !f.availability || ["Unverified", "Recheck Required", "Available"].includes(f.availability);
    return [{ row: p.id, review: d.review.join("\n").slice(0, 4000), fields: { ...f, source_key: `${keyOf(username, p.id)}${n ? `#${n + 1}` : ""}`, source_url: `https://t.me/${username}/${p.id}`,
      availability: open ? (now - p.date > YEAR ? "Recheck Required" : "Available") : f.availability, coa_status: f.coa_status ?? "Unknown" } }];
  });
}

/** Known listings by their key, with a fingerprint of the wording that was saved. */
export type Known = Record<string, string>;
export const postIds = (known: Known) => [...new Set(Object.keys(known).map((k) => Number(/\/(\d+)(?:#\d+)?$/.exec(k)?.[1])).filter((n) => n > 0))].sort((a, b) => b - a);
export const changed = (rows: OwnRow[], known: Known) => rows.filter((r) => known[r.fields.source_key] !== undefined && known[r.fields.source_key] !== sameText(r.fields.description ?? ""));
