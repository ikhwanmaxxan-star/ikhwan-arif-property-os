/** What a full backup holds. The restore script and the tests read the same names, so imports stay out of this file. */
export type Tables = Record<string, Record<string, unknown>[]>;
export type Manifest = { app: "al-arf-os"; format: 1; made: string; user_id: string; tables: Record<string, number>; files: { path: string; bytes: number; sha256: string }[]; missing: string[]; videos: boolean };

const VIDEO = /\.(mp4|mov|webm)$/i;
/** Every stored file that a record points to, once each. */
export function filePaths(t: Tables, videos = true) {
  const all = Object.values(t).flat().flatMap((r) => ["path", "receipt_path", "slip_path", "logo_path"].map((k) => r[k])).filter((p): p is string => typeof p === "string" && p !== "");
  return [...new Set(all)].filter((p) => videos || !VIDEO.test(p));
}
/** Leaving out videos still makes a full backup when there are none. */
export const isFull = (t: Tables, videos: boolean) => videos || filePaths(t).length === filePaths(t, false).length;
export const counts = (t: Tables) => Object.fromEntries(Object.entries(t).map(([k, rows]) => [k, rows.length]));
/** A backup is worth keeping only when nothing is missing from it. */
export const complete = (m: Manifest) => m.missing.length === 0;
