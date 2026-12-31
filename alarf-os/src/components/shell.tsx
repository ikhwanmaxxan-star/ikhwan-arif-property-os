"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { Bell, Building2, Home, ImageIcon, LayoutDashboard, IdCard, Settings, Users, Wallet } from "lucide-react";
import { Mark } from "./display";
import { Terrace, wordmark } from "./masthead";
import { OWNER } from "@/lib/company";

const NAV: { href: string; label: string; short?: string; icon: typeof Home }[] = [
  { href: "/", label: "Dashboard", short: "Home", icon: LayoutDashboard }, { href: "/projek", label: "Projects", icon: Home }, { href: "/owner", label: "Owners", icon: Users }, { href: "/staf", label: "Staff", icon: IdCard }, { href: "/kewangan", label: "Finance", icon: Wallet }, { href: "/syarikat", label: "Company", icon: Building2 },
  { href: "/poster", label: "Posters", icon: ImageIcon }, { href: "/tetapan", label: "Settings", icon: Settings },
];

export function Shell({ children, company, waiting }: { children: React.ReactNode; company: string; waiting: number }) {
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
  const bell = <Link href="/peringatan" aria-label={waiting ? `Reminders, ${waiting} waiting` : "Reminders"} title="Reminders" aria-current={path === "/peringatan" ? "page" : undefined} className="btn btn-icon relative"><Bell className="size-5" />{waiting > 0 && <span className="num absolute -top-0.5 -right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-lamp px-1 text-xs font-bold text-lampink">{waiting > 99 ? "99+" : waiting}</span>}</Link>;
  // Seven buttons fit a phone, so Settings sits beside the bell there.
  const tools = <span className="flex shrink-0 gap-2"><Link href="/tetapan" aria-label="Settings" title="Settings" aria-current={path === "/tetapan" ? "page" : undefined} className="btn btn-icon lg:hidden"><Settings className="size-5" /></Link>{bell}</span>;
  return (
    <div className="lg:pl-60">
      <div className="dusk" aria-hidden><div className="absolute inset-x-0 bottom-0 h-[38vh] opacity-20"><Terrace lit={false} /></div></div>
      <aside className="glass fixed! inset-y-4 left-4 hidden w-56 flex-col px-4 py-6 lg:flex">
        <Link href="/" className="wide mb-10 flex items-center gap-3 px-3 text-lg font-semibold"><Mark className="w-8" />Al-Arf OS</Link>
        <nav aria-label="Menu" className="grid gap-1.5">
          {items.map(({ href, label, icon: Icon, on }) => <Link key={href} href={href} aria-current={on ? "page" : undefined} className={`flex h-12 items-center gap-3.5 rounded-full px-4 text-[15px] font-medium transition-colors ${on ? "bg-raised text-ink [&>svg]:text-lamp" : "text-dim hover:text-ink"}`}><Icon className="size-[19px]" strokeWidth={1.75} />{label}</Link>)}
        </nav>
      </aside>
      <main key={path} className="settle mx-auto max-w-6xl px-4 pt-6 pb-32 sm:px-8 sm:pt-10 lg:pb-16">
        {path === "/" ? <div className="-mt-2 mb-3 flex justify-end">{tools}</div> : <div className="mb-6 flex items-center justify-between gap-3 border-b border-line pb-3"><p className="flex min-w-0 flex-wrap items-baseline gap-x-3 text-sm text-dim"><span className="wordmark text-base text-ink">{wordmark(company)}</span>Fully owned by {OWNER}</p>{tools}</div>}
        {children}
      </main>
      <nav aria-label="Menu" className="glass dock fixed! inset-x-3 bottom-[max(12px,env(safe-area-inset-bottom))] z-20 grid grid-cols-7 rounded-[26px] p-1.5 lg:hidden">
        {items.filter((n) => n.href !== "/tetapan").map(({ href, label, short, icon: Icon, on }) => <Link key={href} href={href} aria-current={on ? "page" : undefined} className={`flex h-14 flex-col items-center justify-center gap-1 rounded-[20px] text-[11px] font-medium tracking-tight ${on ? "bg-raised text-ink [&>svg]:text-lamp" : "text-dim"}`}><Icon className="size-5" strokeWidth={1.75} />{short ?? label}</Link>)}
      </nav>
    </div>
  );
}
