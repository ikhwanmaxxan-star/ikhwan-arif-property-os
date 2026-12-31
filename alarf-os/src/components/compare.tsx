"use client";

import { useState } from "react";

/** Drag anywhere on the picture, or use the arrow keys, to move the line between before and after. */
export function Compare({ before, after, words = { before: "Before", after: "After", label: "Compare before and after" } }: { before: string; after: string; words?: { before: string; after: string; label: string } }) {
  const [x, setX] = useState(50);
  return (
    <div className="relative aspect-[4/3] w-full touch-pan-y overflow-hidden rounded-[20px] bg-panel select-none">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={after} alt={words.after} draggable={false} className="absolute inset-0 size-full object-cover" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={before} alt={words.before} draggable={false} className="absolute inset-0 size-full object-cover" style={{ clipPath: `inset(0 ${100 - x}% 0 0)` }} />
      <span className="absolute bottom-3 left-3 rounded-lg bg-bg px-2.5 py-1 text-sm font-semibold">{words.before}</span><span className="absolute right-3 bottom-3 rounded-lg bg-lamp px-2.5 py-1 text-sm font-semibold text-lampink">{words.after}</span>
      <span className="pointer-events-none absolute inset-y-0 w-[3px] -translate-x-1/2 bg-lamp" style={{ left: `${x}%` }}><span className="absolute top-1/2 left-1/2 flex size-10 -translate-1/2 items-center justify-center rounded-full bg-lamp font-bold text-lampink">↔</span></span>
      <input type="range" min={0} max={100} value={x} onChange={(e) => setX(Number(e.target.value))} aria-label={words.label} className="absolute inset-0 size-full cursor-ew-resize opacity-0" />
    </div>
  );
}
