"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, Building2, CalendarDays, CheckSquare, LayoutDashboard, LogOut, Megaphone, Menu, Search, Settings, Users } from "lucide-react";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { signOut } from "@/lib/actions/auth";
import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/master", label: "Master List", icon: Search },
  { href: "/properties", label: "My Listings", icon: Building2 },
  { href: "/advertising", label: "Advertising", icon: Megaphone },
  { href: "/leads", label: "CRM & Leads", icon: Users },
  { href: "/tasks", label: "Follow-Up Tasks", icon: CheckSquare },
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/reports", label: "Reports", icon: BarChart3 },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icon.svg" alt="" className="size-8 rounded-lg ring-1 ring-white/10" />
      <span className="leading-tight">
        <span className="block text-sm font-semibold">Ikhwan Arif</span>
        <span className="block text-xs opacity-70">Property OS</span>
      </span>
    </span>
  );
}

function NavContent({ name, due, onNavigate }: { name: string; due: number; onNavigate?: () => void }) {
  const path = usePathname();
  return (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <Link href="/dashboard" onClick={onNavigate} className="px-5 py-5 text-white"><Logo /></Link>
      <nav aria-label="Main" className="flex-1 space-y-0.5 px-3">
        {ITEMS.map(({ href, label, icon: Icon }) => {
          const active = path === href || path.startsWith(`${href}/`);
          return (
            <Link key={href} href={href} onClick={onNavigate} aria-current={active ? "page" : undefined}
              className={cn("flex h-9 items-center gap-3 rounded-md px-3 text-sm transition-colors hover:bg-sidebar-active hover:text-white", active && "bg-sidebar-active font-medium text-white [&>svg]:text-[#4cc79a]")}>
              <Icon className="size-4 shrink-0" />
              <span className="flex-1">{label}</span>
              {href === "/tasks" && due > 0 && (
                <span className="rounded bg-white/10 px-1.5 text-xs text-white tabular-nums" title="Due today or overdue">{due}</span>
              )}
            </Link>
          );
        })}
      </nav>
      <div className="flex items-center gap-2 border-t border-white/10 p-3">
        <p className="min-w-0 flex-1 truncate px-2 text-sm text-white">{name}</p>
        <form action={signOut}>
          <button className="rounded-md p-2 hover:bg-sidebar-active hover:text-white" aria-label="Sign out" title="Sign out"><LogOut className="size-4" /></button>
        </form>
      </div>
    </div>
  );
}

export function Sidebar(props: { name: string; due: number }) {
  return <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 lg:block print:hidden"><NavContent {...props} /></aside>;
}

export function MobileNav(props: { name: string; due: number }) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger className="-ml-2 rounded-md p-2 lg:hidden" aria-label="Open menu"><Menu className="size-5" /></SheetTrigger>
      <SheetContent side="left" className="w-64 gap-0 border-0 p-0 [&>button]:text-white" aria-describedby={undefined}>
        <SheetTitle className="sr-only">Menu</SheetTitle>
        <NavContent {...props} onNavigate={() => setOpen(false)} />
      </SheetContent>
    </Sheet>
  );
}
