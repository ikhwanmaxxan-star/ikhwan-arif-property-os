"use client";

import { SlidersHorizontal } from "lucide-react";
import { DOT } from "@/components/grades/grade-badge";
import { Input } from "@/components/ui/input";
import type { Deal } from "@/lib/deal";
import { GRADE_ALL, type GradePick, letterOf, pickGrades, type Rules, type Sort, SORTS } from "@/lib/grading";
import { cn } from "@/lib/utils";

const TABS = [["", "All grades"], ["A", "Grade A"], ["B", "Grade B"], ["C", "Grade C"], ["U", "Ungraded"]] as const;
const TICKS = [["cheapest", "Cheapest in the development"], ["belowSale", "Below transaction value"], ["belowAsk", "Below average asking price"], ["cheaper", "Murah dari iklan lain (ungraded)"], ["dropped", "Price reduced"], ["fresh", "Grade A posted in the last 7 days"]] as const;

export function GradeFilters({ deals, rules, pick, set, sort, setSort }: { deals: Deal[]; rules: Rules; pick: GradePick; set: (p: GradePick) => void; sort: Sort; setSort: (s: Sort) => void }) {
  const rest = pickGrades(deals, { ...pick, grade: "" }, rules), used = (["bmv", "ask", "max", "confidence", ...TICKS.map(([k]) => k)] as const).filter((k) => pick[k]).length;
  const number = (label: string, k: "bmv" | "ask" | "max", unit: string) => (
    <label className="text-[13px] font-medium">{label}<span className="relative mt-1.5 block"><Input inputMode="decimal" autoComplete="off" value={pick[k] ? pick[k].toLocaleString("en-MY") : ""} placeholder="Any" onChange={(e) => { const n = Number(e.target.value.replace(/[^\d.]/g, "")); set({ ...pick, [k]: Number.isFinite(n) ? Math.min(n, 1e9) : 0 }); }} className={cn("bg-card font-normal", unit === "RM" ? "pl-10" : "pr-8")} /><span className={cn("pointer-events-none absolute inset-y-0 flex items-center text-xs text-muted-foreground", unit === "RM" ? "left-3" : "right-3")}>{unit}</span></span></label>
  );
  const box = "h-9 w-full rounded-lg border border-input bg-card px-2.5 text-sm text-foreground";
  return (
    <div className="space-y-3">
      <div role="group" aria-label="Grade" className="flex flex-wrap gap-2">{TABS.map(([v, label]) => (
        <button key={v} type="button" aria-pressed={pick.grade === v} onClick={() => set({ ...pick, grade: v })} className={cn("inline-flex items-center gap-1.5 rounded-full border bg-card px-3.5 py-2 text-sm font-medium whitespace-nowrap hover:bg-accent", pick.grade === v && "border-brand bg-brand-soft text-brand")}>
          {v && <span className={cn("size-2 rounded-full", DOT[v])} />}{label} <span className="tabular-nums opacity-70">{v ? rest.filter((d) => letterOf(d) === v).length : rest.length}</span></button>
      ))}</div>
      <div className="flex flex-wrap items-start gap-3">
        <label className="flex items-center gap-2 text-[13px] text-muted-foreground">Sort<select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className={cn(box, "w-auto")}>{SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        <details className="min-w-0 flex-1 basis-60">
          <summary className="inline-flex h-9 cursor-pointer list-none items-center gap-1.5 rounded-lg border border-input bg-card px-3 text-sm font-medium [&::-webkit-details-marker]:hidden"><SlidersHorizontal className="size-4" />More filters{used > 0 && ` (${used})`}</summary>
          <div className="mt-3 space-y-4 rounded-xl border bg-card p-4">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{number("Below transactions, at least", "bmv", "%")}{number("Below other ads, at least", "ask", "%")}{number("Highest price", "max", "RM")}
              <label className="text-[13px] font-medium">Confidence<select value={pick.confidence} onChange={(e) => set({ ...pick, confidence: e.target.value as GradePick["confidence"] })} className={cn(box, "mt-1.5 font-normal")}><option value="">Any</option><option value="Medium">Medium or High</option><option value="High">High only</option></select></label></div>
            <div className="flex flex-wrap gap-x-5 gap-y-2.5">{TICKS.map(([k, l]) => <label key={k} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={pick[k]} onChange={(e) => set({ ...pick, [k]: e.target.checked })} className="size-4 accent-(--brand)" />{l}</label>)}</div>
            {used > 0 && <button type="button" className="text-sm font-medium text-brand hover:underline" onClick={() => set({ ...GRADE_ALL, grade: pick.grade })}>Clear these filters</button>}
          </div>
        </details>
      </div>
    </div>
  );
}
