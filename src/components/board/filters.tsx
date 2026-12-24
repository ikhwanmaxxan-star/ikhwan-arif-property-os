"use client";

import { DebouncedInput, FilterSelect, useFilters } from "@/components/shared/filters";
import { cn } from "@/lib/utils";

export type Choice = [value: string, label: string, count?: number];

/** One row of buttons. Pressing the chosen one again takes it off. */
export function Chips({ k, label, options }: { k: string; label: string; options: Choice[] }) {
  const { get, set } = useFilters();
  return (
    <div>
      <p className="mb-1.5 text-[13px] font-medium text-muted-foreground">{label}</p>
      <div role="group" aria-label={label} className="flex flex-wrap gap-2">
        {options.map(([v, text, n]) => (
          <button key={v} type="button" aria-pressed={get(k) === v} onClick={() => set({ [k]: get(k) === v ? "" : v })}
            className={cn("rounded-full border bg-card px-3.5 py-2 text-sm font-medium whitespace-nowrap hover:bg-accent", get(k) === v && "border-brand bg-brand-soft text-brand")}>{text}{n !== undefined && <>{" "}<span className="tabular-nums opacity-70">{n.toLocaleString()}</span></>}</button>
        ))}
      </div>
    </div>
  );
}

export function BoardFilters({ types, statuses, prices, areas, rent }: { types: Choice[]; statuses: Choice[]; prices: Choice[]; areas: string[]; rent: boolean }) {
  const { get, set } = useFilters();
  return (
    <div className="space-y-4">
      {rent && <div role="group" aria-label="Sale or rent" className="flex gap-1 rounded-xl bg-muted p-1 sm:w-fit">{[["", "For sale"], ["rent", "For rent"]].map(([v, text]) => (
        <button key={v} type="button" aria-pressed={get("deal") === v} onClick={() => set({ deal: v, price: "" })} className={cn("flex-1 rounded-lg px-4 py-2 text-sm font-medium text-muted-foreground", get("deal") === v && "bg-primary text-primary-foreground")}>{text}</button>))}</div>}
      <div className="grid gap-3 sm:grid-cols-[1fr_14rem]">
        <DebouncedInput k="q" icon aria-label="Search" placeholder="Name or area, e.g. Cheras" maxLength={200} />
        <FilterSelect k="area" label="Area" all="All areas" options={areas} />
      </div>
      <Chips k="status" label="Status" options={statuses} />
      <Chips k="type" label="Type" options={types} />
      <Chips k="price" label="Price" options={prices} />
    </div>
  );
}
