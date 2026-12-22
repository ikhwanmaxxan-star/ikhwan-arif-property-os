"use client";

import { useState } from "react";
import { toast } from "sonner";
import { useFormAction } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { saveFlipCosts } from "@/lib/actions/radar";
import { flip, FLIP_FIELDS, type FlipCosts } from "@/lib/flip";
import { formatRM } from "@/lib/format";
import { cn } from "@/lib/utils";

const read = (s: string) => { const n = Number(s.replace(/,/g, "")); return s.trim() && Number.isFinite(n) && n >= 0 ? n : null; };

export function FlipCalculator({ price, value, basis, costs }: { price: number; value: number | null; basis: "Transaction" | "Asking" | null; costs: FlipCosts }) {
  const [buy, setBuy] = useState(String(price)), [sell, setSell] = useState(value ? String(value) : "");
  const [form, setForm] = useState(() => Object.fromEntries(FLIP_FIELDS.map((f) => [f.key, String(costs[f.key])])) as Record<keyof FlipCosts, string>);
  const { pending, run } = useFormAction();
  const parsed = Object.fromEntries(FLIP_FIELDS.map((f) => { const n = read(form[f.key]); return [f.key, n !== null && n <= f.max ? n : null]; })) as Record<keyof FlipCosts, number | null>;
  const valid = Object.values(parsed).every((v) => v !== null), b = read(buy), s = read(sell);
  const r = valid && b && s ? flip(b, s, parsed as FlipCosts) : null;
  const box = (label: string, val: string, set: (v: string) => void, unit: string, hint?: string) => (
    <label key={label} className="min-w-0 text-[13px] font-medium">{label}
      <span className="relative mt-1.5 block"><Input inputMode="decimal" autoComplete="off" value={val} onChange={(e) => set(e.target.value)} aria-invalid={read(val) === null || undefined} className={cn("bg-card font-normal", unit === "RM" ? "pl-10" : "pr-16")} />
        <span className={cn("pointer-events-none absolute inset-y-0 flex items-center text-xs font-normal text-muted-foreground", unit === "RM" ? "left-3" : "right-3")}>{unit}</span></span>
      {hint && <span className="mt-1 block text-xs font-normal text-muted-foreground">{hint}</span>}
    </label>
  );
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="grid content-start gap-4 sm:grid-cols-2">
        {box("Buying price", buy, setBuy, "RM", "The asking price, until you agree another")}
        {box("Selling price", sell, setSell, "RM", basis === "Transaction" ? "The estimate from completed sales" : basis === "Asking" ? "From asking prices. Real sales are usually lower." : "Enter what you expect to sell for")}
        {FLIP_FIELDS.map((f) => box(f.label, form[f.key], (v) => setForm({ ...form, [f.key]: v }), f.unit, f.hint))}
        <Button type="button" variant="outline" className="bg-card sm:col-span-2 sm:justify-self-start" disabled={!valid || pending} onClick={() => run(() => saveFlipCosts(parsed), () => { toast.success("Costs saved for every property"); })}>Use these costs for every property</Button>
      </div>
      <div>
        {r ? <>
          <p className="text-sm text-muted-foreground">Estimated profit after costs</p>
          <p data-testid="flip-profit" className={cn("mt-1 text-2xl font-bold tabular-nums", r.profit < 0 && "text-bad")}>{r.profit < 0 ? "−" : ""}{formatRM(Math.abs(Math.round(r.profit)))}</p>
          <p className="mt-1 text-sm text-muted-foreground">Cash needed: about {formatRM(Math.round(r.cash))}{r.onCash !== null && `, a return of ${r.onCash.toFixed(0)}% on it`}</p>
          <dl className="mt-4 divide-y text-sm">
            <div className="flex justify-between gap-3 py-2"><dt>Selling price less buying price</dt><dd className="tabular-nums">{formatRM(Math.round(s! - b!))}</dd></div>
            {r.lines.map(([k, v]) => <div key={k} className="flex justify-between gap-3 py-2 text-muted-foreground"><dt>{k}</dt><dd className="tabular-nums">{formatRM(Math.round(v))}</dd></div>)}
            <div className="flex justify-between gap-3 py-2 font-semibold"><dt>Total costs</dt><dd className="tabular-nums">{formatRM(Math.round(r.costs))}</dd></div>
          </dl>
        </> : <p className="text-sm text-muted-foreground">Enter a buying price, a selling price and every cost to see the profit.</p>}
        <p className="mt-4 text-xs text-muted-foreground">For a Malaysian citizen buying in their own name. People who flip often may be charged income tax instead of gains tax. Check the figures with a lawyer and a tax agent before you commit.</p>
      </div>
    </div>
  );
}
