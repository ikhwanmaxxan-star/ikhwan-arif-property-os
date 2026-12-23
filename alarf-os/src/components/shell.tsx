"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, ImageIcon, LayoutDashboard, Settings, Users } from "lucide-react";

const NAV = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard }, { href: "/projek", label: "Projek", icon: Home }, { href: "/owner", label: "Owner", icon: Users },
  { href: "/poster", label: "Poster", icon: ImageIcon }, { href: "/tetapan", label: "Tetapan", icon: Settings },
];

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const items = NAV.map((n) => ({ ...n, on: n.href === "/" ? path === "/" : path.startsWith(n.href) }));
  return (
    <div className="lg:pl-56">
      <aside className="fixed inset-y-0 left-0 hidden w-56 flex-col border-r border-line p-4 lg:flex">
        <Link href="/" className="wide mb-7 flex items-center gap-3 px-2 pt-2 text-lg font-extrabold">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.svg" alt="" className="size-9" />Al-Arf OS
        </Link>
        <nav aria-label="Menu" className="grid gap-1">
          {items.map(({ href, label, icon: Icon, on }) => <Link key={href} href={href} aria-current={on ? "page" : undefined} className={`flex h-11 items-center gap-3 rounded-[10px] px-3 font-medium ${on ? "bg-raised text-ink [&>svg]:text-lamp" : "text-dim hover:text-ink"}`}><Icon className="size-5" />{label}</Link>)}
        </nav>
      </aside>
      <main className="mx-auto max-w-6xl px-4 pt-5 pb-28 sm:px-7 sm:pt-8 lg:pb-14">{children}</main>
      <nav aria-label="Menu" className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-line bg-panel pb-[env(safe-area-inset-bottom)] lg:hidden">
        {items.map(({ href, label, icon: Icon, on }) => <Link key={href} href={href} aria-current={on ? "page" : undefined} className={`flex h-16 flex-col items-center justify-center gap-1 text-xs font-medium ${on ? "text-ink [&>svg]:text-lamp" : "text-dim"}`}><Icon className="size-5" />{label}</Link>)}
      </nav>
    </div>
  );
}
