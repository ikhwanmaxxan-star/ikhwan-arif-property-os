"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { FlaskConical, Moon, Search, Sun } from "lucide-react";
import { toast } from "sonner";
import { useFormAction } from "@/components/shared/form";
import { setDemoMode } from "@/lib/actions/demo";
import { Button } from "@/components/ui/button";

export function QuickSearch() {
  const router = useRouter();
  const hidden = ["/dashboard", "/master", "/matching"].includes(usePathname());
  const [q, setQ] = useState("");
  if (hidden) return <span className="flex-1" />;
  return (
    <form className="relative min-w-0 flex-1 max-sm:invisible" onSubmit={(e) => { e.preventDefault(); if (q.trim()) router.push(`/master?${new URLSearchParams({ q: q.trim().slice(0, 200) })}`); }}>
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <input value={q} onChange={(e) => setQ(e.target.value)} aria-label="Quick search" placeholder="Search listings" enterKeyHint="search" autoComplete="off" maxLength={200}
        className="h-9 w-full max-w-sm rounded-full border bg-card pr-4 pl-9 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25" />
    </form>
  );
}

export function ThemeToggle() {
  return (
    <button type="button" aria-label="Switch light or dark mode" title="Light or dark mode" className="rounded-full p-2 text-muted-foreground hover:bg-accent hover:text-foreground max-lg:text-white/85 max-lg:hover:bg-white/15 max-lg:hover:text-white"
      onClick={() => { const dark = document.documentElement.classList.toggle("dark"); document.cookie = `look=${dark ? "dark" : "light"};path=/;max-age=31536000;samesite=lax`; }}>
      <Moon className="size-4.5 dark:hidden" /><Sun className="hidden size-4.5 dark:block" />
    </button>
  );
}

export function DemoButton({ on, label, variant = "outline" }: { on: boolean; label: string; variant?: "outline" | "default" }) {
  const router = useRouter();
  const { pending, run } = useFormAction();
  return (
    <Button type="button" size="sm" variant={variant} className={variant === "outline" ? "bg-card text-foreground" : ""} disabled={pending}
      onClick={() => run(() => setDemoMode(on), () => { toast.success(on ? "Demo Mode is on" : "Live Mode is on"); router.push("/dashboard"); router.refresh(); })}>
      <FlaskConical />{pending ? (on ? "Preparing examples…" : "Switching…") : label}
    </Button>
  );
}
