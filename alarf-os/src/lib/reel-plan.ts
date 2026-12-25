/** The running order of a video. No imports, so the tests run it directly. Times are in seconds. */
export type Scene = { start: number; length: number; after: number } & ({ kind: "pair"; before: number; reveal: number; turn: number } | { kind: "after" } | { kind: "end" });
/** The most photos of each side in one video, which keeps it under 30 seconds. */
export const MOST = 4;

/** Each before photo turns into the after photo of the same place in the list; spare after photos follow, then the closing card. */
export function plan(before: number, after: number, turn: number) {
  const scenes: Scene[] = []; let start = 0;
  const add = (s: Scene) => { scenes.push(s); start = Math.round((start + s.length) * 100) / 100; };
  for (let i = 0; i < after; i++) {
    if (i < before) { const reveal = i ? 1.2 : 2; add({ kind: "pair", start, before: i, after: i, reveal, turn, length: reveal + turn + 1.8 }); }
    else add({ kind: "after", start, after: i, length: 2 });
  }
  if (after) add({ kind: "end", start, after: after - 1, length: 3.6 });
  return { scenes, length: start };
}
