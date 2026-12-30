"use client";

import { useState } from "react";
import { ExternalLink, Plus } from "lucide-react";
import { toast } from "sonner";
import { FormErrors, useFormAction } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { addSeenPrices } from "@/lib/actions/radar";
import { formatRM } from "@/lib/format";
import { type Analysis, groupOf, spokenName } from "@/lib/grading";
import { FREE_SITES } from "@/lib/radar";
import type { Hit } from "@/lib/telegram-live";
import { MOST_PRICES, typedPrices } from "@/lib/typed-prices";
import { cn } from "@/lib/utils";

const SITES = FREE_SITES.filter((s) => s.kind === "asking");

const title = (t: string) => t.toLowerCase().replace(/(?<![a-z'])[a-z]/g, (c) => c.toUpperCase());
/** The name NAPIC gives the development when its sales were found, because it is the surest to match. Else the name in the ad. */
const projectOf = (h: Hit, a: Analysis) => title((a.sale?.scope === "Project" && a.sales[0]?.name.split(", ")[0]) || h.ask?.project_name || spokenName(h));

/** The person opens a property site, reads a few asking prices and types them here. The app never reads the site itself. */
export function SeenPrices({ h, a, need, busy, after }: { h: Hit; a: Analysis; need: number; busy: boolean; after?: () => void }) {
  const ad = h.ask, land = a.basis === "Land", known = land ? h.more.land : h.more.size;
  const [site, setSite] = useState(""), [text, setText] = useState(""), [scheme, setScheme] = useState(() => projectOf(h, a)), [size, setSize] = useState(known ? String(Math.round(known)) : "");
  const { pending, errors, run } = useFormAction();
  if (!ad || !groupOf(ad.category, ad.storeys)) return <p className="text-[13px] text-muted-foreground">The property type is not clear, so prices from other sites cannot be compared with this home.</p>;
  const { prices, unclear } = typedPrices(text), sqft = Number(size.replace(/,/g, "")), left = Math.max(0, need - (a.ask?.n ?? 0));
  const place = scheme.trim() || h.area, wrongSize = Boolean(size.trim()) && !(sqft > 0), ready = site && prices.length > 0 && prices.length <= MOST_PRICES && !unclear.length && !wrongSize && (known === null || size.trim());
  const save = () => run(() => addSeenPrices({ source_name: site, scheme, area: ad.area ?? "", category: ad.category, storeys: ad.storeys && ad.storeys >= 1 && ad.storeys <= 9 ? ad.storeys : null, state: ad.state, tenure: ad.tenure === "Freehold" || ad.tenure === "Leasehold" ? ad.tenure : null, built_up_sqft: !land && sqft > 0 ? sqft : null, land_sqft: land && sqft > 0 ? sqft : null, prices }), ({ added }) => {
    toast.success(added ? `${added} ${added === 1 ? "price" : "prices"} added${after ? ". Comparing again" : ""}` : "These prices are already recorded");
    setText(""); if (added) after?.();
  });
  return (
    <FormErrors errors={errors}>
      <form noValidate aria-label="Add prices you see" className="space-y-4 rounded-xl border bg-card p-4" onSubmit={(e) => { e.preventDefault(); if (ready && !pending && !busy) save(); }}>
        <div><h4 className="text-sm font-semibold">Add prices you see</h4><p className="mt-0.5 text-[13px] text-muted-foreground">These sites do not let apps collect their ads. Open one, then type the asking prices of similar homes.{left > 0 && ` ${left} more needed for a grade.`}</p></div>
        <fieldset><legend className="text-[13px] font-medium">1. Open a site</legend>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">{SITES.map((s) => <Button key={s.name} asChild variant="outline" className={cn("bg-card", site === s.name && "border-brand text-brand")}><a href={`https://www.google.com/search?q=${encodeURIComponent(`site:${s.host} ${place} ${place === h.area ? "" : h.area} for sale`)}`} target="_blank" rel="noopener noreferrer" aria-current={site === s.name || undefined} onClick={() => setSite(s.name)}>{s.name}<ExternalLink /></a></Button>)}</div>
        </fieldset>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-[13px] font-medium">Project<Input name="scheme" className="mt-1.5 bg-card font-normal" value={scheme} maxLength={200} onChange={(e) => setScheme(e.target.value)} /></label>
          <label className="text-[13px] font-medium">{land ? "Land" : "Built-up"} size of those homes (sqft)<Input name="size" className="mt-1.5 bg-card font-normal" value={size} inputMode="numeric" maxLength={12} aria-invalid={wrongSize || undefined} onChange={(e) => setSize(e.target.value)} /></label>
        </div>
        <label className="block text-[13px] font-medium">2. Type the asking prices{site && ` from ${site}`}<Input name="prices" className="mt-1.5 bg-card font-normal" value={text} maxLength={240} autoComplete="off" placeholder="690k 720k 750k" onChange={(e) => setText(e.target.value)} /></label>
        <div aria-live="polite" className="text-[13px]">
          {prices.length > 0 && <p className="tabular-nums">{prices.map(formatRM).join(", ")}</p>}
          {unclear.length > 0 && <p className="text-warn">Not a price: {unclear.slice(0, 5).join(", ")}</p>}
          {prices.length > MOST_PRICES && <p className="text-warn">Add up to {MOST_PRICES} prices at a time.</p>}
          {prices.length > 0 && !site && <p className="text-warn">Open the site they come from first.</p>}
        </div>
        <Button type="submit" disabled={!ready || pending || busy} className="w-full sm:w-auto"><Plus />{prices.length > 1 ? `Add ${prices.length} prices` : "Add price"}{after && " and compare"}</Button>
      </form>
    </FormErrors>
  );
}
