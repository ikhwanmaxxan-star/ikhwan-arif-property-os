"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

/** A row of tabs that scrolls sideways on a phone. The open tab is always brought into view, also when the page is opened from a link. */
export function TabBar({ label, items }: { label: string; items: { label: string; href: string; on: boolean; n?: number }[] }) {
  const nav = useRef<HTMLElement>(null), open = items.findIndex((x) => x.on);
  useEffect(() => { const box = nav.current, el = box?.children[open] as HTMLElement | undefined; if (box && el) box.scrollLeft = el.offsetLeft - box.offsetLeft - (box.clientWidth - el.offsetWidth) / 2; }, [open]);
  return <nav ref={nav} aria-label={label} className="mt-6 mb-6 flex gap-6 overflow-x-auto border-b border-line sm:gap-7">{items.map((x) => <Link key={x.label} href={x.href} scroll={false} aria-current={x.on ? "page" : undefined} className="tab shrink-0">{x.label}{x.n ? <span className="num ml-1.5 text-dim">{x.n}</span> : null}</Link>)}</nav>;
}
