"use client";

import { useEffect, useState } from "react";
import { ExternalLink, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { soldFor } from "@/lib/actions/price-check";
import { formatRM } from "@/lib/format";
import { adTypes, FEW, type Middle, pricePlan, SOLD_MONTHS, type Sold, WEB_SEARCHES, webQuestion } from "@/lib/price-check";
import type { Hit } from "@/lib/telegram-live";

const Price = ({ v, what }: { v?: Middle; what: string }) => !v ? <span className="text-muted-foreground">None found</span> : (
  <><span className="font-semibold tabular-nums">{formatRM(v.mid)}</span><span className="block text-xs text-muted-foreground tabular-nums">{v.n} {what}{v.n >= FEW && v.low !== v.high && <>, mostly {formatRM(v.low)} to {formatRM(v.high)}</>}</span></>
);

/** Prices for the whole search: sold, asked in Telegram, and a link that asks a web search for the property sites. */
export function PriceCheck({ q, hits }: { q: string; hits?: Hit[] }) {
  const plan = pricePlan(q), [got, setGot] = useState<{ q: string; sold: Sold | null; error: string } | null>(null), here = Boolean(plan);
  useEffect(() => {
    if (!here) return;
    let live = true;
    soldFor(q).then((r) => { if (live) setGot({ q, sold: r.ok ? r.data : null, error: r.ok ? "" : r.error }); }).catch(() => { if (live) setGot({ q, sold: null, error: "Sold prices could not be loaded. Search again." }); });
    return () => { live = false; };
  }, [q, here]);
  if (!plan) return null;
  const now = got?.q === q ? got : null, sold = now?.sold ?? null, ads = adTypes(hits ?? []);
  const types = [...new Set([...(sold?.types.map((t) => t.type) ?? []), ...[...ads.keys()].filter(plan.wanted)])], question = webQuestion(plan.label, sold);
  return (
    <section aria-label="Price check" className="space-y-3 rounded-xl border bg-card p-4">
      <div><h2 className="text-sm font-semibold">Prices for {plan.label}</h2><p className="mt-0.5 text-[13px] text-muted-foreground">Middle price of each type, all sizes together. Open a listing to compare homes of the same size.</p></div>
      {!now ? <p role="status" className="flex items-center gap-2 text-[13px] text-muted-foreground"><Loader2 className="size-4 animate-spin" />Finding sold prices</p>
        : now.error ? <p role="alert" className="text-sm text-destructive">{now.error}</p>
        : !types.length ? <p className="text-sm text-muted-foreground">No sold prices found for this place in the last {SOLD_MONTHS} months.</p> : (
          <ul className="divide-y text-sm">{types.map((t) => (
            <li key={t} className="py-2.5 first:pt-0 last:pb-0"><p className="font-medium">{t}</p>
              <dl className="mt-1 grid grid-cols-2 gap-3">
                <div><dt className="text-xs text-muted-foreground">Sold (NAPIC)</dt><dd><Price v={sold?.types.find((x) => x.type === t)} what="sold" /></dd></div>
                {hits && <div><dt className="text-xs text-muted-foreground">Telegram results</dt><dd><Price v={ads.get(t)} what="ads" /></dd></div>}
              </dl>
            </li>))}</ul>)}
      {sold && <p className="text-xs text-muted-foreground">Sold in the last {SOLD_MONTHS} months{sold.capped && ", newest 1,000 only"}.</p>}
      <div className="border-t pt-3"><p className="text-[13px] font-medium">Compare with property websites</p>
        <div className="mt-2 flex flex-wrap gap-2">{WEB_SEARCHES.map((w, i) => <Button key={w.name} asChild={Boolean(now)} disabled={!now} variant={i ? "outline" : "default"} className={i ? "bg-card" : ""}>{now ? <a href={w.href(question)} target="_blank" rel="noopener noreferrer">Ask {w.name}<ExternalLink /></a> : <span>Ask {w.name}</span>}</Button>)}</div>
        <p className="mt-2 text-xs text-muted-foreground">Free. It opens with the question ready. Check each price on its link, because AI can be wrong.</p>
      </div>
    </section>
  );
}
