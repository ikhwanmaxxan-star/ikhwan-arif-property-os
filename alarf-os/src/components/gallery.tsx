"use client";

import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";

type Words = { open: string; close: string; next: string; prev: string };
/** Photos in a grid. Each opens full size, with arrows, the arrow keys, or a swipe to move on. */
export function Gallery({ list, title, words }: { list: string[]; title: string; words: Words }) {
  const box = useRef<HTMLDialogElement>(null), from = useRef(0), [at, setAt] = useState<number | null>(null);
  const go = (n: number) => setAt((i) => (i === null ? i : (i + n + list.length) % list.length));
  return (
    <>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3">{list.map((src, i) => (
        <li key={src} className={i % 5 === 0 ? "col-span-2" : ""}><button type="button" aria-label={`${words.open} ${i + 1}`} onClick={() => { setAt(i); box.current?.showModal(); }} className={`zoom block w-full overflow-hidden rounded-[18px] bg-panel ${i % 5 === 0 ? "aspect-[3/2] sm:h-full sm:aspect-auto" : "aspect-square"}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt={`${title}, ${i + 1}`} loading="lazy" className="size-full object-cover" /></button></li>))}</ul>
      <dialog ref={box} aria-label={title} onClose={() => setAt(null)} onKeyDown={(e) => { if (e.key === "ArrowRight") go(1); if (e.key === "ArrowLeft") go(-1); }} className="m-0! h-dvh! max-h-none! w-screen! max-w-none! overflow-hidden! rounded-none! border-0! bg-black/90!">
        {at !== null && <div className="relative flex size-full touch-pan-y items-center justify-center" onPointerDown={(e) => { from.current = e.clientX; }} onPointerUp={(e) => { const d = e.clientX - from.current; if (Math.abs(d) > 50) go(d < 0 ? 1 : -1); }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={list[at]} alt={`${title}, ${at + 1}`} draggable={false} className="max-h-full max-w-full object-contain select-none" />
          <p className="num absolute top-5 left-5 rounded-full bg-black/60 px-3 py-1.5 text-sm">{at + 1} / {list.length}</p>
          <button type="button" aria-label={words.close} onClick={() => box.current?.close()} className="btn absolute top-4 right-4 size-11 p-0!"><X className="size-5" /></button>
          {list.length > 1 && <><button type="button" aria-label={words.prev} onClick={() => go(-1)} className="btn absolute bottom-6 left-4 size-12 p-0! sm:top-1/2 sm:bottom-auto"><ChevronLeft className="size-5" /></button><button type="button" aria-label={words.next} onClick={() => go(1)} className="btn absolute right-4 bottom-6 size-12 p-0! sm:top-1/2 sm:bottom-auto"><ChevronRight className="size-5" /></button></>}
        </div>}
      </dialog>
    </>
  );
}
