"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { AnalysisPanel } from "@/components/grades/analysis-panel";
import { DealCards } from "@/components/grades/deal-cards";
import { GradeFilters } from "@/components/grades/grade-filters";
import type { useGrading } from "@/components/grades/use-grading";
import { Button } from "@/components/ui/button";
import type { Deal, DealTrack } from "@/lib/deal";
import { GRADE_ALL, pickGrades, type Rules, type Sort, sortGrades } from "@/lib/grading";
import { cn } from "@/lib/utils";

const PAGE = 24;
/** Ads graded in earlier searches, shown until the next search. */
export function GradedListings({ deals, rules, open, market }: { deals: Deal[]; rules: Rules; open?: string; market?: ReturnType<typeof useGrading> }) {
  const [pick, setPick] = useState(GRADE_ALL), [sort, setSort] = useState<Sort>("best"), [saved, setSaved] = useState(false), [size, setSize] = useState(PAGE), [first, setFirst] = useState(open);
  const [changed, setChanged] = useState<Record<string, Partial<DealTrack>>>({});
  if (!deals.length) return null;
  const now = deals.map((d): Deal => { const r = market?.results.get(d.hit.key), track = { ...(r?.track ?? d.track!), ...changed[d.hit.key] }; return { hit: r ? { ...r.hit, key: d.hit.key } : d.hit, a: r?.a ?? d.a, track, own: track.own_grade }; });
  const list = saved ? now.filter((d) => d.track?.saved) : now, shown = sortGrades(pickGrades(list, pick, rules), sort, rules), n = now.filter((d) => d.track?.saved).length;
  const one = first ? now.find((d) => d.track?.id === first) : undefined;
  const shared = { rules, busy: false, step: market?.step, again: market && ((d: Deal) => void market.again([d], true, 1)), onTrack: (key: string, c: Partial<DealTrack>) => setChanged((x) => ({ ...x, [key]: { ...x[key], ...c } })) };
  return (
    <section className="space-y-4" aria-label="Graded listings">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-bold tracking-tight">Graded listings</h2>
        <div role="group" aria-label="Which listings" className="flex gap-1 rounded-xl bg-muted p-1">{([[false, "All", now.length], [true, "Saved", n]] as const).map(([v, l, c]) => <button key={l} type="button" aria-pressed={saved === v} onClick={() => setSaved(v)} className={cn("rounded-lg px-3.5 py-1.5 text-sm font-medium text-muted-foreground", saved === v && "bg-primary text-primary-foreground")}>{l} <span className="tabular-nums opacity-70">{c}</span></button>)}</div>
      </div>
      {market?.step && <p role="status" className="flex items-center gap-2 text-[13px] text-muted-foreground"><Loader2 className="size-4 animate-spin" />{market.step}</p>}
      {market?.problem && <p role="alert" className="rounded-lg bg-warn-soft px-4 py-3 text-sm text-warn">{market.problem}</p>}
      <GradeFilters rules={rules} deals={list} pick={pick} set={setPick} sort={sort} setSort={setSort} />
      {shown.length ? <DealCards deals={shown.slice(0, size)} {...shared} /> : <p className="rounded-xl border bg-card p-6 text-center text-sm text-muted-foreground">{saved && !n ? "Nothing saved yet. Press Save on a listing." : "No listing matches these filters."}</p>}
      {shown.length > size && <Button variant="outline" className="bg-card" onClick={() => setSize(size + PAGE)}>Show more</Button>}
      {one?.a && <AnalysisPanel d={one} {...shared} close={() => setFirst(undefined)} />}
    </section>
  );
}
