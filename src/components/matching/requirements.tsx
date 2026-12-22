"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { FEATURE_WORDS, groupOf, placeName, REQ_LABEL, toPlace, type Criteria, type Level, type Req, type ReqKey } from "@/lib/buyer";
import { BUMI_STATUSES, FURNISHINGS, LOT_POSITIONS, MASTER_CATEGORIES, RENOVATIONS, TENURES, TITLE_TYPES } from "@/lib/constants";
import { cn } from "@/lib/utils";

const TERRACE = ["Terrace House", "Single Storey Terrace", "Double Storey Terrace", "Triple Storey Terrace"];
const one = (l: readonly string[]) => l.map((x) => [x]);
const CHOICES: Partial<Record<ReqKey, string[][]>> = {
  category: [[...TERRACE, "Townhouse", "Semi-Detached", "Bungalow"], ["Condominium", "Apartment", "Serviced Residence", "Flat", "Studio"], TERRACE, ...one(MASTER_CATEGORIES.filter((c) => c !== "Terrace House"))],
  tenure: one(TENURES), bumi_status: one(BUMI_STATUSES), title_type: one(TITLE_TYPES), furnishing: one(FURNISHINGS), lot_position: [...one(LOT_POSITIONS), ["Corner Lot", "End Lot"]],
  renovation: [["Renovated", "Partially Renovated"], ...one(RENOVATIONS)],
};
const START: Partial<Record<ReqKey, Req["value"]>> = { price_max: 500_000, price_min: 100_000, bedrooms: 3, bathrooms: 2, parking: 1, storeys: 2, built_up: 1000, land: 1300, bmv: 15 };
const LEVELS: [Level, string][] = [["must", "Mandatory"], ["prefer", "Preferred"], ["ignore", "Ignore"]];

function Value({ req, set }: { req: Req; set: (v: Req["value"]) => void }) {
  const label = REQ_LABEL[req.key], choices = CHOICES[req.key];
  if (typeof req.value === "number") return (
    <Input key={req.value} aria-label={label} inputMode="numeric" defaultValue={req.value.toLocaleString("en-MY")} className="h-9 bg-card tabular-nums"
      onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
      onBlur={(e) => { const n = Number(e.target.value.replace(/[^\d.]/g, "")); if (e.target.value.trim() && Number.isFinite(n) && n !== req.value) set(Math.min(n, 1e10)); else e.target.value = (req.value as number).toLocaleString("en-MY"); }} />
  );
  if (choices) {
    const now = JSON.stringify(req.value), all = choices.map((c) => JSON.stringify(c));
    return <NativeSelect aria-label={label} className="h-9 bg-card" value={now} onChange={(e) => set(JSON.parse(e.target.value))}>{(all.includes(now) ? all : [now, ...all]).map((c) => <option key={c} value={c}>{groupOf(JSON.parse(c))}</option>)}</NativeSelect>;
  }
  if (FEATURE_WORDS[req.key]) return <span className="flex h-9 items-center text-sm text-muted-foreground">Stated in the listing</span>;
  const text = req.key === "location" ? (req.value as string[][]).map(placeName).join(", ") : (req.value as string[]).join(", ");
  return (
    <Input key={text} aria-label={label} defaultValue={text} maxLength={300} placeholder="Separate with commas" className="h-9 bg-card" onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
      onBlur={(e) => {
        const parts = e.target.value.split(",").map((x) => x.trim().toLowerCase()).filter((x) => x.length > 1).slice(0, 20);
        if (!parts.length || e.target.value === text) { e.target.value = text; return; }
        set(req.key === "location" ? parts.flatMap((x) => { const p = toPlace(x); return p ? [p] : []; }) : parts);
      }} />
  );
}

export function Requirements({ criteria: c, onChange }: { criteria: Criteria; onChange: (c: Criteria) => void }) {
  const put = (i: number, patch: Partial<Req>) => onChange({ ...c, reqs: c.reqs.map((r, n) => (n === i ? { ...r, ...patch } : r)) });
  const free = (Object.keys(REQ_LABEL) as ReqKey[]).filter((k) => !c.reqs.some((r) => r.key === k));
  const [ask, setAsk] = useState<"location" | "keyword" | "exclude" | "flex" | null>(null);
  const answer = (t: string) => {
    if (ask === "flex") { const n = Math.round(Number(t)); if (!(n >= 1 && n <= 50)) return; onChange({ ...c, flex: n }); }
    else if (ask) {
      const list = t.toLowerCase().split(",").map((x) => x.trim()).filter((x) => x.length > 1).slice(0, 20);
      const value = ask === "location" ? list.flatMap((x) => { const p = toPlace(x); return p ? [p] : []; }) : list;
      if (!value.length) return;
      onChange({ ...c, reqs: [...c.reqs, { key: ask, level: "must", value }] });
    }
    setAsk(null);
  };
  const budget = c.reqs.some((r) => r.key === "price_max" && r.level !== "ignore");
  return (
    <div>
      <ul className="divide-y">
        {c.reqs.map((r, i) => (
          <li key={r.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 py-3 sm:grid-cols-[9.5rem_minmax(0,1fr)_auto_auto]" data-req={r.key}>
            <span className={cn("text-sm font-medium", r.level === "ignore" && "text-muted-foreground line-through")}>{REQ_LABEL[r.key]}</span>
            <div className="max-sm:order-3 max-sm:col-span-2 [&>div]:w-full"><Value req={r} set={(value) => put(i, { value })} /></div>
            <div role="radiogroup" aria-label={`${REQ_LABEL[r.key]} importance`} className="inline-flex rounded-lg bg-secondary p-0.5 max-sm:order-4">
              {LEVELS.map(([v, label]) => (
                <button key={v} type="button" role="radio" aria-checked={r.level === v} onClick={() => put(i, { level: v })}
                  className={cn("rounded-md px-2.5 py-1.5 text-[13px] text-muted-foreground transition-colors hover:text-foreground", r.level === v && (v === "must" ? "bg-primary font-medium text-primary-foreground hover:text-primary-foreground" : "bg-card font-medium text-foreground shadow-sm"))}>{label}</button>
              ))}
            </div>
            <button type="button" aria-label={`Remove ${REQ_LABEL[r.key]}`} title="Remove" onClick={() => onChange({ ...c, reqs: c.reqs.filter((_, n) => n !== i) })} className="justify-self-end rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"><X className="size-4" /></button>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-end gap-3 border-t pt-4">
        <label className="text-[13px]"><span className="mb-1 block text-muted-foreground">Looking to</span>
          <NativeSelect className="h-9 bg-card" value={c.txn} onChange={(e) => onChange({ ...c, txn: e.target.value as Criteria["txn"] })}><option value="For Sale">Buy</option><option value="For Rent">Rent</option></NativeSelect></label>
        <label className="text-[13px]"><span className="mb-1 block text-muted-foreground">Add a requirement</span>
          <NativeSelect className="h-9 bg-card" value="" onChange={(e) => {
            const key = e.target.value as ReqKey;
            if (key === "location" || key === "keyword" || key === "exclude") return setAsk(key);
            onChange({ ...c, reqs: [...c.reqs, { key, level: FEATURE_WORDS[key] ? "prefer" : "must", value: START[key] ?? CHOICES[key]?.[0] ?? FEATURE_WORDS[key]! }] });
          }}><option value="" disabled>Choose</option>{free.map((k) => <option key={k} value={k}>{REQ_LABEL[k]}</option>)}</NativeSelect></label>
        {budget && (
          <label className="text-[13px]"><span className="mb-1 block text-muted-foreground">Budget flexibility</span>
            <NativeSelect className="h-9 bg-card" value={String(c.flex)} onChange={(e) => {
              if (e.target.value !== "custom") return onChange({ ...c, flex: Number(e.target.value) });
              setAsk("flex");
            }}><option value="0">Strict</option><option value="5">Up to 5% over</option><option value="10">Up to 10% over</option>{![0, 5, 10].includes(c.flex) && <option value={String(c.flex)}>Up to {c.flex}% over</option>}<option value="custom">Custom…</option></NativeSelect></label>
        )}
      </div>
      <Dialog open={ask !== null} onOpenChange={(o) => !o && setAsk(null)}>
        <DialogContent className="sm:max-w-md">
          <form onSubmit={(e) => { e.preventDefault(); answer(String(new FormData(e.currentTarget).get("answer"))); }}>
            <DialogHeader><DialogTitle>{ask === "flex" ? "Budget flexibility" : ask ? REQ_LABEL[ask] : ""}</DialogTitle>
              <DialogDescription>{ask === "flex" ? "How many percent above the budget is still acceptable?" : ask === "location" ? "Name one or more areas, separated by commas." : "Type one or more words, separated by commas."}</DialogDescription></DialogHeader>
            <Input key={ask} name="answer" aria-label="Answer" className="my-5" autoComplete="off" required {...(ask === "flex" ? { type: "number", min: 1, max: 50 } : { maxLength: 300, minLength: 2 })} />
            <DialogFooter><Button type="submit">Add</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
