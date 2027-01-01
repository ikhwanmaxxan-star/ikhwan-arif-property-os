"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { BarChart3, Bell, Bot, Building2, CalendarDays, CheckSquare, Handshake, Heart, LayoutDashboard, LogOut, Inbox, Megaphone, Menu, MessagesSquare, PanelLeft, Radar, Search, Send, Settings, Sparkles, TextSearch, Upload, Users, UsersRound } from "lucide-react";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { signOut } from "@/lib/actions/auth";
import { cn } from "@/lib/utils";

const GROUPS = [
  { title: "Main", items: [
    { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard }, { href: "/master", label: "Smart Search", icon: Search }, { href: "/telegram", label: "Telegram Search", icon: TextSearch }, { href: "/matching", label: "Buyer Matching", icon: Sparkles },
    { href: "/deals", label: "Deal Matcher", icon: Handshake }, { href: "/radar", label: "BMV Radar", icon: Radar }, { href: "/wanted", label: "WTB Posts", icon: MessagesSquare },
    { href: "/leads", label: "WTB Leads", icon: Users }, { href: "/assistant", label: "Owner Assistant", icon: Bot }, { href: "/master?tab=fav", label: "Favourites", icon: Heart }, { href: "/alerts", label: "Alerts", icon: Bell },
  ] },
  { title: "My work", items: [
    { href: "/properties", label: "My Listings", icon: Building2 }, { href: "/advertising", label: "Advertising", icon: Megaphone }, { href: "/tasks", label: "Follow-Up Tasks", icon: CheckSquare }, { href: "/calendar", label: "Calendar", icon: CalendarDays },
  ] },
  { title: "Management", items: [
    { href: "/master/telegram", label: "Telegram Sources", icon: Send }, { href: "/master/submissions", label: "Agent Submissions", icon: Inbox }, { href: "/master/import", label: "Import Listings", icon: Upload }, { href: "/reports", label: "Reports", icon: BarChart3 }, { href: "/team", label: "Team", icon: UsersRound }, { href: "/settings", label: "Settings", icon: Settings },
  ] },
];
/** Only the owner sees these. */
const OWNER = ["/team", "/assistant"];
const ALL = GROUPS.flatMap((g) => g.items.map((i) => i.href));

/** The most specific menu entry for the open page. */
function useActive() {
  const path = usePathname(), tab = useSearchParams().get("tab");
  if (path === "/master" && tab === "fav") return "/master?tab=fav";
  return ALL.filter((h) => path === h || path.startsWith(`${h}/`)).sort((a, b) => b.length - a.length)[0];
}

export function Logo({ className, mini }: { className?: string; mini?: boolean }) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icon.svg" alt="" className="size-9 shrink-0" />
      <span className={cn("text-lg font-bold tracking-tight", mini && "in-data-[nav=mini]:hidden")}>Harta<span className="text-gold">OS</span></span>
    </span>
  );
}

const keep = (name: string, value: string) => { document.cookie = `${name}=${value};path=/;max-age=31536000;samesite=lax`; };

function NavContent({ name, due, owner, mini, onNavigate }: { name: string; due: number; owner: boolean; mini?: boolean; onNavigate?: () => void }) {
  const active = useActive();
  const hide = mini && "in-data-[nav=mini]:hidden";
  return (
    <div className="flex h-full flex-col glass-navy text-sidebar-foreground">
      <Link href="/dashboard" onClick={onNavigate} className="px-4.5 py-4 text-white"><Logo mini={mini} /></Link>
      <nav aria-label="Main" className="flex-1 scheme-dark space-y-4 overflow-y-auto [scrollbar-color:rgb(255_255_255/0.35)_transparent] [scrollbar-width:thin] px-3 pb-3">
        {GROUPS.map((g) => (
          <div key={g.title} className="space-y-0.5">
            <p className={cn("px-3 pb-1 text-xs opacity-70", hide)}>{g.title}</p>
            {g.items.filter((i) => owner || !OWNER.includes(i.href)).map(({ href, label, icon: Icon }) => (
              <Link key={href} href={href} onClick={onNavigate} aria-current={active === href ? "page" : undefined} title={label}
                className={cn("flex h-9 items-center gap-3 rounded-lg px-3.5 text-sm transition-colors hover:bg-white/10 hover:text-white", active === href && "bg-white/15 shadow-[inset_0_1px_0_rgb(255_255_255/0.18)] font-semibold text-white [&>svg]:text-gold")}>
                <Icon className="size-4.5 shrink-0" />
                <span className={cn("flex-1", hide)}>{label}</span>
                {href === "/tasks" && due > 0 && <span className={cn("rounded-full bg-gold px-1.5 text-xs font-semibold text-gold-foreground tabular-nums", hide)} title="Due today or overdue">{due}</span>}
              </Link>
            ))}
          </div>
        ))}
      </nav>
      <div className={cn("flex items-center gap-1 border-t border-white/10 p-3", mini && "in-data-[nav=mini]:flex-col")}>
        <p className={cn("min-w-0 flex-1 truncate px-2 text-sm text-white", hide)}>{name}</p>
        {mini && (
          <button type="button" aria-label="Collapse or expand menu" title="Collapse or expand menu" className="rounded-lg p-2 hover:bg-white/10 hover:text-white"
            onClick={() => { const d = document.documentElement.dataset; if (d.nav) { delete d.nav; keep("nav", ""); } else { d.nav = "mini"; keep("nav", "mini"); } }}><PanelLeft className="size-4" /></button>
        )}
        <form action={signOut}>
          <button className="rounded-lg p-2 hover:bg-white/10 hover:text-white" aria-label="Sign out" title="Sign out"><LogOut className="size-4" /></button>
        </form>
      </div>
    </div>
  );
}

export function Sidebar(props: { name: string; due: number; owner: boolean }) {
  return <aside className="fixed inset-y-0 left-0 z-30 hidden w-(--nav) transition-[width] lg:block print:hidden"><NavContent {...props} mini /></aside>;
}

export function MobileNav(props: { name: string; due: number; owner: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger className="-ml-2 rounded-lg p-2 lg:hidden" aria-label="Open menu"><Menu className="size-5" /></SheetTrigger>
      <SheetContent side="left" className="w-64 gap-0 border-0 p-0 [&>button]:text-white" aria-describedby={undefined}>
        <SheetTitle className="sr-only">Menu</SheetTitle>
        <NavContent {...props} onNavigate={() => setOpen(false)} />
      </SheetContent>
    </Sheet>
  );
}

const BOTTOM = [["/dashboard", "Home", LayoutDashboard], ["/master", "Search", Search], ["/radar", "Radar", Radar], ["/matching", "Match", Sparkles], ["/deals", "Deals", Handshake], ["/leads", "Leads", Users]] as const;
export function BottomNav() {
  const active = useActive();
  return (
    <nav aria-label="Quick links" className="fixed inset-x-0 bottom-0 z-30 grid h-15 grid-cols-6 border-t glass-bar lg:hidden print:hidden">
      {BOTTOM.map(([href, label, Icon]) => (
        <Link key={href} href={href} aria-current={active === href ? "page" : undefined} className={cn("flex flex-col items-center justify-center gap-0.5 text-xs text-muted-foreground", active === href && "font-semibold text-brand")}>
          <span className={cn("rounded-full px-3.5 py-0.5", active === href && "bg-brand-soft")}><Icon className="size-5" /></span>{label}
        </Link>
      ))}
    </nav>
  );
}
