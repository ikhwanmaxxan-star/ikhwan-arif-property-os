"use client";

import { ALL, countIf, DEALS, KINDS, type Picked, TYPE_CHOICES } from "@/lib/live-filter";
import type { Hit } from "@/lib/telegram-live";
import { cn } from "@/lib/utils";

/** Buttons above the Telegram results. Pressing the chosen one again takes it off. */
export function LiveFilters({ hits, picked, pick }: { hits: Hit[]; picked: Picked; pick: (p: Picked) => void }) {
  const row = (label: string, k: "kind" | "type", options: readonly (readonly [string, string])[]) => {
    const shown = options.map(([v, text]) => ({ v, text, n: countIf(hits, picked, { [k]: v }) })).filter((o) => o.n > 0 || picked[k] === o.v);
    if (!shown.length) return null;
    return (
      <div role="group" aria-label={label} className="flex flex-wrap gap-2">
        {shown.map(({ v, text, n }) => (
          <button key={v} type="button" aria-pressed={picked[k] === v} onClick={() => pick({ ...picked, [k]: picked[k] === v ? "" : v })}
            className={cn("rounded-full border bg-card px-3.5 py-2 text-sm font-medium whitespace-nowrap hover:bg-accent", picked[k] === v && "border-brand bg-brand-soft text-brand")}>{text} <span className="tabular-nums opacity-70">{n}</span></button>
        ))}
      </div>
    );
  };
  return (
    <div className="space-y-3">
      <div role="group" aria-label="Sale or rent" className="flex gap-1 rounded-xl bg-muted p-1 sm:w-fit">
        {DEALS.map(([v, text]) => (
          <button key={v} type="button" aria-pressed={picked.deal === v} onClick={() => pick({ ...picked, deal: v, kind: v === "rent" ? ALL.kind : picked.kind })}
            className={cn("flex-1 rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap text-muted-foreground sm:px-4", picked.deal === v && "bg-primary text-primary-foreground")}>{text} <span className="tabular-nums opacity-70">{countIf(hits, picked, { deal: v, ...(v === "rent" && { kind: ALL.kind }) })}</span></button>
        ))}
      </div>
      {picked.deal !== "rent" && row("How it is sold", "kind", KINDS)}
      {row("Property type", "type", TYPE_CHOICES)}
    </div>
  );
}
