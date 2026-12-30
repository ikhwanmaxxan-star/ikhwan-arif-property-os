"use client";

import { useState } from "react";
import { Bookmark, BookmarkCheck, Copy, ExternalLink, Flame, Tag, TrendingDown, TrendingUp } from "lucide-react";
import { toast } from "sonner";
import { AnalysisPanel } from "@/components/grades/analysis-panel";
import { GradeBadge } from "@/components/grades/grade-badge";
import { copyText } from "@/components/properties/controls";
import { StatusBadge } from "@/components/shared/display";
import { useFormAction } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import { keepDeal } from "@/lib/actions/grades";
import type { Deal, DealTrack } from "@/lib/deal";
import { formatRM } from "@/lib/format";
import { cheaperThanAds, pct, type Rules } from "@/lib/grading";
import { priceText } from "@/lib/telegram-live";
import { cn } from "@/lib/utils";

const day = (s: number) => new Date(s * 1000).toLocaleDateString("en-MY", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kuala_Lumpur" });
const rm = (n: number | null | undefined) => (n == null ? null : formatRM(Math.round(n)));
export const upgraded = (t: Deal["track"]) => (t?.prev_grade === "B" && t.last_grade === "A" ? "B to A" : t?.prev_grade === "C" && t.last_grade === "B" ? "C to B" : t?.prev_grade === "C" && t.last_grade === "A" ? "C to A" : null);

type Props = { rules: Rules; busy?: boolean; again?: (d: Deal) => void; step?: string; onTrack?: (key: string, change: Partial<DealTrack>) => void };
export function DealCards({ deals, ...rest }: { deals: Deal[] } & Props) {
  const [open, setOpen] = useState<string | null>(null), shown = deals.find((d) => d.hit.key === open);
  if (!deals.length) return null;
  return (
    <>
      <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{deals.map((d) => <Card key={d.hit.key} d={d} {...rest} view={() => setOpen(d.hit.key)} />)}</ul>
      {shown?.a && <AnalysisPanel d={shown} rules={rest.rules} step={rest.step} again={rest.again} onTrack={rest.onTrack} close={() => setOpen(null)} />}
    </>
  );
}

function Card({ d, rules, busy, view, onTrack }: { d: Deal; view: () => void } & Props) {
  const { hit: h, a, track: t } = d, { pending, run } = useFormAction(), up = upgraded(t), graded = Boolean(h.ask && !h.rent), cheap = graded ? cheaperThanAds(h, a, rules) : null;
  const facts: [string, React.ReactNode, string?][] = a ? ([
    ["Asking PSF", a.psf ? `RM${Math.round(a.psf).toLocaleString("en-MY")}` : null], ["Transaction value", rm(a.sale?.value)], ["Average asking", rm(a.ask?.average)], ["Median asking", rm(a.ask?.median)], ["Lowest competitor", rm(a.ask?.low)],
    [(a.sale?.discount ?? 0) < 0 ? "Above transactions" : "Below transactions", a.sale ? pct(a.sale.discount) : null, a.sale && a.sale.discount > 0 ? "text-ok" : a.sale && a.sale.discount < 0 ? "text-bad" : ""],
    [(a.ask?.discount ?? 0) < 0 ? "Above market asking" : "Below market asking", a.ask ? pct(a.ask.discount) : null, a.ask && a.ask.discount > 0 ? "text-ok" : a.ask && a.ask.discount < 0 ? "text-bad" : ""],
    ["Potential price gap", a.sale ? `${a.sale.gap < 0 ? "−" : ""}${rm(Math.abs(a.sale.gap))}` : null], ["Comparable sales", String(a.found.sales)], ["Competing listings", String(a.found.ads)],
  ] as [string, React.ReactNode, string?][]).filter(([, v]) => v !== null) : [];
  const drop = t && t.drops > 0 && h.price !== null && t.first_price > h.price ? t.first_price - h.price : 0;
  return (
    <li className="flex flex-col rounded-xl border bg-card p-4" data-deal>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="text-lg font-semibold whitespace-nowrap tabular-nums">{priceText(h)}</p>
        {graded && <GradeBadge a={a} own={d.own ?? t?.own_grade} busy={busy} />}
      </div>
      <p className="mt-0.5 font-medium break-words">{h.title}{h.kind !== "Subsale" && <StatusBadge value={h.kind} className="ml-2 align-middle" />}</p>
      <p className="mt-1 text-[13px] text-muted-foreground">{[h.area, ...h.facts].filter(Boolean).join(" · ")}</p>
      {cheap && <p lang="ms" data-cheaper className="mt-2 rounded-lg bg-ok-soft px-2.5 py-1.5 text-[13px] text-ok"><span className="flex items-center gap-1.5 font-semibold"><Tag className="size-4 shrink-0" />Murah dari iklan lain</span>{pct(cheap.pct)} lebih murah dari {cheap.n} iklan lain. Bukan gred, harga jualan belum disahkan.</p>}
      {(a?.cheapest || drop > 0 || up) && <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px] font-medium">
        {a?.cheapest && <span className="inline-flex items-center gap-1"><Flame className="size-4 text-gold" />Cheapest among {a.ask!.n + 1} units</span>}
        {drop > 0 && <span className="inline-flex items-center gap-1"><TrendingDown className="size-4 text-ok" />{formatRM(drop)} lower than first posted</span>}
        {up && <span className="inline-flex items-center gap-1 text-ok"><TrendingUp className="size-4" />Grade went from {up}</span>}
      </p>}
      {a && graded && <>
        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 border-t pt-3 text-[13px]">{facts.map(([k, v, tone]) => <div key={k} className="min-w-0"><dt className="text-xs text-muted-foreground">{k}</dt><dd className={cn("font-medium tabular-nums", tone)}>{v}</dd></div>)}</dl>
        {a.grade === "U" && a.missing.length > 0 && <p className="mt-2 text-[13px] text-muted-foreground">Not graded: {a.missing.slice(0, 2).join(". ")}.</p>}
      </>}
      {h.missing.length > 0 && <p className="mt-2 text-[13px] text-warn">{h.missing.join(". ")}.</p>}
      <p className="mt-3 mb-4 text-[13px] break-words text-muted-foreground">{h.channel} · {day(h.date)}{h.copies > 0 && ` · also posted ${h.copies} more ${h.copies === 1 ? "time" : "times"}`}</p>
      {!h.url && <p className="mb-3 text-[13px] text-muted-foreground">This small group has no post links. Open {h.channel} in Telegram and search there.</p>}
      <div className="mt-auto flex flex-wrap gap-2">
        {a && graded && <Button size="sm" className="flex-1" onClick={view}>View analysis</Button>}
        {h.url && <Button asChild size="sm" variant={a && graded ? "outline" : "default"} className={cn("flex-1", a && graded && "bg-card")}><a href={h.url} target="_blank" rel="noreferrer"><ExternalLink />Open in Telegram</a></Button>}
        {h.url && <Button size="sm" variant="outline" className="bg-card" aria-label="Copy link" title="Copy link" onClick={() => copyText(h.url!, "Link copied")}><Copy /></Button>}
        {t && <Button size="sm" variant="outline" className="bg-card" aria-pressed={t.saved} disabled={pending} onClick={() => run(() => keepDeal(t.id, !t.saved), () => { onTrack?.(h.key, { saved: !t.saved }); toast.success(t.saved ? "Removed from saved" : "Saved"); })}>{t.saved ? <BookmarkCheck className="text-brand" /> : <Bookmark />}{t.saved ? "Saved" : "Save"}</Button>}
      </div>
    </li>
  );
}
