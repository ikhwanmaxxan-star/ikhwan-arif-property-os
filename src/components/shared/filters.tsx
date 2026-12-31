"use client";

import { createContext, useContext, useEffect, useRef, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Loader2, Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { shown } from "@/lib/constants";
import { cn } from "@/lib/utils";

type Ctx = { get: (k: string) => string; set: (patch: Record<string, string>) => void; pending: boolean };
const FilterContext = createContext<Ctx | null>(null);
export function useFilters() {
  const c = useContext(FilterContext);
  if (!c) throw new Error("useFilters must be used inside <FilterProvider>");
  return c;
}

/** Keeps filters in the URL, so a filtered list can be bookmarked and survives Back. */
export function FilterProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const [pending, start] = useTransition();
  // Latest intended query, so quick successive changes don't overwrite each other.
  const latest = useRef(sp.toString());
  useEffect(() => {
    latest.current = sp.toString();
  }, [sp]);
  const set = (patch: Record<string, string>) => {
    const u = new URLSearchParams(latest.current);
    Object.entries(patch).forEach(([k, v]) => (v ? u.set(k, v) : u.delete(k)));
    if (!("page" in patch)) u.delete("page");
    latest.current = u.toString();
    start(() => router.replace(u.size ? `${path}?${u}` : path, { scroll: false }));
  };
  return <FilterContext.Provider value={{ get: (k) => sp.get(k) ?? "", set, pending }}>{children}</FilterContext.Provider>;
}

export function DebouncedInput({ k, className, icon, ...props }: { k: string; icon?: boolean } & React.ComponentProps<"input">) {
  const { get, set, pending } = useFilters();
  const url = get(k);
  const [value, setValue] = useState(url);
  const [seen, setSeen] = useState(url);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const focused = useRef(false);
  if (url !== seen) {
    setSeen(url);
    if (!focused.current) setValue(url); // eslint-disable-line react-hooks/refs
  }
  useEffect(() => () => clearTimeout(timer.current), []);
  const change = (v: string, wait: number) => {
    setValue(v);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => set({ [k]: v.trim() }), wait);
  };
  return (
    <div className={cn("relative", className)}>
      {icon && (pending
        ? <Loader2 className="pointer-events-none absolute top-2.5 left-3 size-4 animate-spin text-muted-foreground" />
        : <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />)}
      <Input {...props} value={value} className={cn("bg-card", icon && "px-9")}
        onFocus={() => { focused.current = true; }} onBlur={() => { focused.current = false; }}
        onChange={(e) => change(e.target.value, 300)} onKeyDown={(e) => e.key === "Enter" && change(value, 0)} />
      {icon && value && (
        <button type="button" aria-label="Clear search" className="absolute top-1 right-1 rounded p-1.5 text-muted-foreground hover:bg-accent" onClick={() => change("", 0)}>
          <X className="size-4" />
        </button>
      )}
    </div>
  );
}

export function FilterSelect({ k, label, options, all }: { k: string; label: string; options: readonly (string | [string, string])[]; all?: string }) {
  const { get, set } = useFilters();
  return (
    <div className="min-w-0 [&>div]:w-full">
      <NativeSelect aria-label={label} value={get(k)} className={cn("bg-card", get(k) && all !== undefined && "border-brand/50 bg-brand-soft")} onChange={(e) => set({ [k]: e.target.value })}>
        {all !== undefined && <option value="">{all}</option>}
        {options.map((o) => {
          const [v, t] = typeof o === "string" ? [o, o] : o;
          return <option key={v} value={v}>{shown(t)}</option>;
        })}
      </NativeSelect>
    </div>
  );
}

/** Dims results while a new filter loads instead of flashing a skeleton. */
export function FilterResults({ children }: { children: React.ReactNode }) {
  const { pending } = useFilters();
  return <div aria-busy={pending} className={cn("transition-opacity", pending && "opacity-60")}>{children}</div>;
}
