/** The running order of a video. No imports, so the tests run it directly. Times are in seconds. */
export type Shot = { kind: "pair"; before: number; after: number } | { kind: "after"; after: number } | { kind: "clip"; clip: number; length: number };
export type Scene = { start: number; length: number } & ({ kind: "pair"; before: number; after: number; reveal: number; turn: number } | { kind: "after"; after: number } | { kind: "clip"; clip: number } | { kind: "end"; last: Shot });
/** The most photos of each side, the most clips, the longest clip and the longest video. */
export const MOST = 4, CLIPS = 10, CLIP_LENGTH = 20, LONGEST = 90;

/** Each before photo turns into the after photo of the same place in the list; spare after photos stand alone. */
export const photoShots = (before: number, after: number): Shot[] => Array.from({ length: after }, (_, i) => (i < before ? { kind: "pair", before: i, after: i } : { kind: "after", after: i }));

/** One scene for each shot, in order, then the closing card. */
export function plan(shots: Shot[], turn: number) {
  const scenes: Scene[] = []; let start = 0;
  const add = (s: Scene) => { scenes.push(s); start = Math.round((start + s.length) * 100) / 100; };
  shots.forEach((s, i) => {
    if (s.kind === "pair") { const reveal = i ? 1.4 : 2; add({ ...s, start, reveal, turn, length: reveal + turn + 1.8 }); }
    else if (s.kind === "after") add({ ...s, start, length: 2.2 });
    else add({ ...s, start });
  });
  if (shots.length) add({ kind: "end", start, last: shots[shots.length - 1], length: 3.6 });
  return { scenes, length: start };
}
/** The list the user arranged: what is gone drops out, and what is new joins at the end. */
export const arrange = (order: string[], now: string[]) => [...order.filter((k) => now.includes(k)), ...now.filter((k) => !order.includes(k))];
