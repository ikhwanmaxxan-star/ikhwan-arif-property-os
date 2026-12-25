"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { Home, ImageIcon, LayoutDashboard, IdCard, Settings, Users } from "lucide-react";
import { Mark } from "./display";
import { wordmark } from "./masthead";
import { OWNER } from "@/lib/company";

const NAV = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard }, { href: "/projek", label: "Projek", icon: Home }, { href: "/owner", label: "Owner", icon: Users }, { href: "/staf", label: "Staf", icon: IdCard },
  { href: "/poster", label: "Poster", icon: ImageIcon }, { href: "/tetapan", label: "Tetapan", icon: Settings },
];

export function Shell({ children, company }: { children: React.ReactNode; company: string }) {
  // Panel edges catch the light near the pointer (see .panel in globals.css).
  useEffect(() => {
    if (!matchMedia("(hover: hover) and (prefers-reduced-motion: no-preference)").matches) return;
    let frame = 0;
    const move = (e: PointerEvent) => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => { const s = document.documentElement.style; s.setProperty("--mx", `${e.clientX}px`); s.setProperty("--my", `${e.clientY}px`); }); };
    addEventListener("pointermove", move, { passive: true });
    return () => { cancelAnimationFrame(frame); removeEventListener("pointermove", move); };
  }, []);
  const path = usePathname();
  const items = NAV.map((n) => ({ ...n, on: n.href === "/" ? path === "/" : path.startsWith(n.href) }));
  return (
    <div className="lg:pl-60">
      <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col border-r border-line px-5 py-7 lg:flex">
        <Link href="/" className="wide mb-10 flex items-center gap-3 px-3 text-lg font-semibold"><Mark className="w-8" />Al-Arf OS</Link>
        <nav aria-label="Menu" className="grid gap-1.5">
          {items.map(({ href, label, icon: Icon, on }) => <Link key={href} href={href} aria-current={on ? "page" : undefined} className={`flex h-12 items-center gap-3.5 rounded-full px-4 text-[15px] font-medium transition-colors ${on ? "bg-raised text-ink [&>svg]:text-lamp" : "text-dim hover:text-ink"}`}><Icon className="size-[19px]" strokeWidth={1.75} />{label}</Link>)}
        </nav>
      </aside>
      <main key={path} className="rise mx-auto max-w-6xl px-4 pt-6 pb-32 sm:px-8 sm:pt-10 lg:pb-16">
        {path !== "/" && <p className="mb-6 flex flex-wrap items-baseline gap-x-3 border-b border-line pb-4 text-sm text-dim"><span className="wordmark text-base text-ink">{wordmark(company)}</span><span lang="en">Fully owned by {OWNER}</span></p>}
        {children}
      </main>
      <nav aria-label="Menu" className="fixed inset-x-3 bottom-[max(12px,env(safe-area-inset-bottom))] z-20 grid grid-cols-6 rounded-[26px] bg-raised/90 p-1.5 shadow-[inset_0_0_0_1px_#3a413f,0_16px_40px_-8px_#000] backdrop-blur-xl lg:hidden">
        {items.map(({ href, label, icon: Icon, on }) => <Link key={href} href={href} aria-current={on ? "page" : undefined} className={`flex h-14 flex-col items-center justify-center gap-1 rounded-[20px] text-[11px] font-medium tracking-tight ${on ? "bg-bg text-ink [&>svg]:text-lamp" : "text-dim"}`}><Icon className="size-5" strokeWidth={1.75} />{label}</Link>)}
      </nav>
    </div>
  );
}
