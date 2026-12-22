"use client";

import { Printer } from "lucide-react";
import { useFilters } from "@/components/shared/filters";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { addDays, isoDay } from "@/lib/format";

/** Presets first, then exact dates. Everything on the page follows this range. */
export function RangeFilter() {
  const { get, set } = useFilters();
  const from = get("from");
  const to = get("to");
  const today = isoDay();
  const month = today.slice(0, 7);
  const lastMonthEnd = addDays(`${month}-01`, -1);
  const presets: [string, string, string][] = [
    ["All time", "", ""], ["Last 7 days", addDays(today, -6), today], ["Last 30 days", addDays(today, -29), today], ["Last 90 days", addDays(today, -89), today],
    ["This month", `${month}-01`, today], ["Last month", `${lastMonthEnd.slice(0, 7)}-01`, lastMonthEnd], ["This year", `${today.slice(0, 4)}-01-01`, today],
  ];
  const current = presets.findIndex(([, f, t]) => f === from && t === to);
  return (
    <div className="mb-6 flex flex-wrap items-center gap-2 print:hidden">
      <NativeSelect aria-label="Period" className="bg-card" value={current} onChange={(e) => { const p = presets[Number(e.target.value)]; if (p) set({ from: p[1], to: p[2] }); }}>
        {current === -1 && <option value={-1}>Custom</option>}
        {presets.map(([l], i) => <option key={l} value={i}>{l}</option>)}
      </NativeSelect>
      <Input type="date" aria-label="From" className="w-auto bg-card" value={from} max={to || undefined} onChange={(e) => set({ from: e.target.value })} />
      <span className="text-sm text-muted-foreground">to</span>
      <Input type="date" aria-label="To" className="w-auto bg-card" value={to} min={from || undefined} onChange={(e) => set({ to: e.target.value })} />
      <Button variant="outline" className="bg-card sm:ml-auto" onClick={() => window.print()}><Printer />Print</Button>
    </div>
  );
}
