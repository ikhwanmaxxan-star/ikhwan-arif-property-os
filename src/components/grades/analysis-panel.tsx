"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Copy, ExternalLink, RefreshCw } from "lucide-react";
import { PriceBars, PriceSpread, SalesTrend } from "@/components/grades/charts";
import { GradeBadge } from "@/components/grades/grade-badge";
import { copyText } from "@/components/properties/controls";
import { useFormAction } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { dealHistory, gradeByHand, type HistoryRow } from "@/lib/actions/grades";
import type { Deal, DealTrack } from "@/lib/deal";
import { formatDate, formatDateTime, formatRM } from "@/lib/format";
import { cheaperThanAds, explain, negotiate, pct, type Rules } from "@/lib/grading";
import { FREE_SITES } from "@/lib/radar";
import { cn } from "@/lib/utils";

const rm = (n: number) => formatRM(Math.round(n)), psf = (n: number | null) => (n ? `RM${Math.round(n).toLocaleString("en-MY")}` : "–"), sqft = (n: number | null) => (n ? Math.round(n).toLocaleString("en-MY") : "–");
const Section = ({ title, note, children }: { title: string; note?: React.ReactNode; children: React.ReactNode }) => <section className="space-y-3"><div><h3 className="font-semibold">{title}</h3>{note && <p className="mt-0.5 text-[13px] text-muted-foreground">{note}</p>}</div>{children}</section>;
const Grid = ({ rows }: { rows: [string, React.ReactNode][] }) => <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-xl border bg-card p-4 sm:grid-cols-3">{rows.map(([k, v]) => <div key={k} className="min-w-0"><dt className="text-xs text-muted-foreground">{k}</dt><dd className="mt-0.5 text-sm font-medium tabular-nums">{v}</dd></div>)}</dl>;
const Table = ({ label, head, children }: { label: string; head: string[]; children: React.ReactNode }) => (
  <div className="max-h-96 overflow-auto rounded-xl border bg-card" tabIndex={0} role="region" aria-label={label}><table className="w-full min-w-[34rem] text-[13px]"><thead className="sticky top-0 bg-popover"><tr className="text-left text-xs text-muted-foreground [&>th]:px-3 [&>th]:py-2 [&>th]:font-medium">{head.map((h) => <th key={h}>{h}</th>)}</tr></thead><tbody className="divide-y [&_td]:px-3 [&_td]:py-2">{children}</tbody></table></div>
);
const Out = ({ url, children }: { url: string | null; children: React.ReactNode }) => (url ? <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-brand hover:underline">{children}<ExternalLink className="size-3 shrink-0" /></a> : <>{children}</>);

export function AnalysisPanel({ d, rules, step, again, onTrack, close }: { d: Deal; rules: Rules; step?: string; again?: (d: Deal) => void; onTrack?: (key: string, change: Partial<DealTrack>) => void; close: () => void }) {
  const { hit: h, track: t } = d, a = d.a!, price = h.price!, { sale, ask } = a, own = d.own ?? t?.own_grade ?? null;
  const [past, setPast] = useState<HistoryRow[] | null>(null), { pending, run } = useFormAction();
  const id = t?.id, at = t?.analysed_at;
  useEffect(() => {
    let live = true;
    if (id) void dealHistory(id).then((r) => { if (live && r.ok) setPast(r.data); }).catch(() => {});
    return () => { live = false; };
  }, [id, at]);
  const cheap = cheaperThanAds(h, a, rules);
  const say = explain(h, a, rules, t), n = negotiate(price, sale?.value ?? null, ask?.median ?? null, rules);
  const [now] = useState(() => Date.now()), days = t ? Math.max(0, Math.floor((now - Date.parse(t.first_posted)) / 864e5)) : null, fell = t ? t.first_price - price : 0;
  const portals = FREE_SITES.filter((s) => s.kind === "asking"), have = (name: string) => ask?.sources.find((s) => s.name.toLowerCase().includes(name.toLowerCase()));
  const google = (host: string) => `https://www.google.com/search?q=${encodeURIComponent(`site:${host} ${h.ask?.project_name ?? h.title} ${h.area}`)}`;
  return (
    <Sheet open onOpenChange={(o) => { if (!o) close(); }}>
      <SheetContent className="w-full gap-0 overflow-y-auto sm:max-w-3xl">
        <header className="flex flex-wrap items-start justify-between gap-3 border-b p-5 pr-12">
          <div className="min-w-0"><SheetTitle className="text-lg break-words">{h.title}</SheetTitle><SheetDescription className="mt-0.5">{[formatRM(price), h.area, ...h.facts].filter(Boolean).join(" · ")}</SheetDescription></div>
          <div className="[&>span]:items-start sm:[&>span]:items-end"><GradeBadge a={a} own={own} /></div>
        </header>
        <div className="space-y-7 p-5">
          <section className="space-y-3 rounded-xl border bg-card p-4" lang="ms">
            <h3 className="font-semibold">Ringkasan analisis</h3>
            <p className="text-sm leading-relaxed">{say.summary.join(" ")}</p>
            {cheap && <p className="rounded-lg bg-ok-soft px-3 py-2 text-sm text-ok"><strong>Murah dari iklan lain.</strong> {pct(cheap.pct)} lebih murah dari median {cheap.n} iklan lain dalam projek yang sama. Ini harga iklan sahaja, bukan harga jualan sebenar.</p>}
            {a.missing.length > 0 && <div className="text-sm" lang="en"><p className="font-medium">Data that is missing</p><ul className="mt-1 list-disc space-y-0.5 pl-5 text-muted-foreground">{a.missing.map((m) => <li key={m}>{m}</li>)}</ul></div>}
            {say.risks.length > 0 && <div className="text-sm"><p className="font-medium">Perlu disemak</p><ul className="mt-1 list-disc space-y-0.5 pl-5 text-muted-foreground">{say.risks.map((m) => <li key={m}>{m}</li>)}</ul></div>}
            <p className="text-xs text-muted-foreground">{a.labels.join(" · ")}. Dikira daripada angka di bawah dengan peraturan tetap. Bukan laporan penilai berdaftar.</p>
          </section>

          {a.grade === "U" && t && <Section title="Your own grade" note="After you check it yourself. It is marked as yours, and alerts and the radar do not use it.">
            <div className="flex flex-wrap gap-2">{(["A", "B", "C"] as const).map((g) => <Button key={g} size="sm" variant={own === g ? "default" : "outline"} className={cn(own !== g && "bg-card")} aria-pressed={own === g} disabled={pending} onClick={() => { const next = own === g ? null : g; run(() => gradeByHand(t.id, next), () => onTrack?.(h.key, { own_grade: next })); }}>Grade {g}</Button>)}</div>
          </Section>}

          <div className="grid gap-3 lg:grid-cols-1"><PriceBars price={price} a={a} /><PriceSpread price={price} a={a} /><SalesTrend price={price} a={a} /></div>

          <Section title="What to offer" note={<span lang="ms">{say.advice}</span>}>
            {n.maxA !== null && <Grid rows={[["Highest price for Grade A", rm(n.maxA)], ["To negotiate off", n.less ? rm(n.less) : "Nothing"], ["Asking now", formatRM(price)]]} />}
            {n.targets.length > 0 && <Table label="Offers" head={["Below transaction value", "Target price", "Off the asking price"]}>{n.targets.map((x) => <tr key={x.pct}><td>{x.pct}%</td><td className="font-medium tabular-nums">{rm(x.price)}</td><td className="tabular-nums">{x.less ? rm(x.less) : "Already there"}</td></tr>)}</Table>}
          </Section>

          <Section title="Completed sales" note={sale ? `${sale.n} sales in ${sale.months} months, ${sale.scope === "Project" ? "same development" : "same area only, not a valuation of this home"}${sale.flagged ? `. ${sale.flagged} unusual ${sale.flagged === 1 ? "price" : "prices"} left out` : ""}.` : "None found for a similar home in the last 24 months."}>
            {sale && <Grid rows={[["Estimated value", rm(sale.value)], ["Average", rm(sale.average)], ["Median", rm(sale.median)], ["Lowest", rm(sale.low)], ["Highest", rm(sale.high)], ["Median PSF", psf(sale.psf)], ["Comparables", sale.n], ["Latest sale", formatDate(sale.latest)], [sale.discount < 0 ? "Asking is above by" : "Asking is below by", pct(sale.discount)]]} />}
            {a.sales.length > 0 && <Table label="Completed sales" head={["Date", "Property", "Size (sqft)", "Price", "PSF", "Source"]}>{a.sales.map((s, i) => <tr key={i}><td className="whitespace-nowrap">{formatDate(s.dated)}</td><td>{s.name}</td><td className="tabular-nums">{sqft(s.size)}</td><td className="font-medium whitespace-nowrap tabular-nums">{formatRM(s.price)}</td><td className="tabular-nums">{psf(s.psf)}</td><td><Out url={s.url ?? (/napic/i.test(s.source) ? "https://napic.jpph.gov.my/en/open-sales-data" : null)}>{s.source}</Out></td></tr>)}</Table>}
          </Section>

          <Section title="Competing ads" note={ask ? `${ask.n} different homes in ${rules.days} days, ${ask.scope === "Project" ? "same development" : "same area"}. ${ask.repeats} repeated ${ask.repeats === 1 ? "ad" : "ads"} not counted${ask.flagged ? `, ${ask.flagged} unusual ${ask.flagged === 1 ? "price" : "prices"} left out` : ""}.` : `None found in ${rules.days} days.`}>
            {ask && <Grid rows={[["Average", rm(ask.average)], ["Median", rm(ask.median)], ["Lowest", rm(ask.low)], ["Highest", rm(ask.high)], ["Average PSF", psf(ask.psf)], ["Price rank", `${ask.rank} of ${ask.n + 1}`], [ask.discount < 0 ? "Dearer than median by" : "Cheaper than median by", pct(ask.discount)]]} />}
            <Table label="Where the asking prices come from" head={["Source", "Average", "Median", "Homes"]}>
              {ask?.sources.map((s) => <tr key={s.name}><td>{s.name}</td><td className="tabular-nums">{rm(s.average)}</td><td className="tabular-nums">{rm(s.median)}</td><td className="tabular-nums">{s.n}</td></tr>)}
              {portals.filter((s) => !have(s.name)).map((s) => <tr key={s.name} className="text-muted-foreground"><td><Out url={google(s.host)}>{s.name}</Out></td><td colSpan={3}>Not connected. Open the site, or add its prices from a file</td></tr>)}
            </Table>
            <p className="text-[13px] text-muted-foreground"><Link href="/radar/data" className="font-medium text-brand hover:underline">Add portal prices or more sales from Excel or CSV</Link></p>
            {a.ads.length > 0 && <Table label="Competing ads" head={["Source", "Property", "Size (sqft)", "Asking", "PSF", "Posted"]}>{a.ads.map((s, i) => <tr key={i}><td><Out url={s.url}>{s.source}</Out></td><td>{s.name}</td><td className="tabular-nums">{sqft(s.size)}</td><td className="font-medium whitespace-nowrap tabular-nums">{formatRM(s.price)}</td><td className="tabular-nums">{psf(s.psf)}</td><td className="whitespace-nowrap">{formatDate(s.dated)}</td></tr>)}</Table>}
          </Section>

          <Section title="How it was matched"><dl className="divide-y rounded-xl border bg-card px-4 text-sm">{a.checks.map(([k, v]) => <div key={k} className="grid gap-x-4 py-2.5 sm:grid-cols-[9rem_1fr]"><dt className="text-muted-foreground">{k}</dt><dd>{v}</dd></div>)}</dl></Section>

          {t && <Section title="Price history">
            <Grid rows={[["First price", formatRM(t.first_price)], ["Now", formatRM(price)], ["Change", fell ? `${fell > 0 ? "−" : "+"}${formatRM(Math.abs(fell))} (${pct((fell * 100) / t.first_price)})` : "None"], ["Reductions", t.drops], ["Days on the market", days], ["Grade before", t.prev_grade ? `Grade ${t.prev_grade}` : "None"]]} />
            {past && past.length > 1 && <Table label="Price history" head={["Date", "Price", "Grade"]}>{[...past].reverse().map((x, i) => <tr key={i}><td>{formatDate(x.dated)}</td><td className="font-medium tabular-nums">{formatRM(x.price)}</td><td>{x.grade ? (x.grade === "U" ? "Ungraded" : `Grade ${x.grade}, ${x.confidence?.toLowerCase()} confidence`) : "Not graded then"}</td></tr>)}</Table>}
          </Section>}
          <footer className="flex flex-wrap items-center gap-2 border-t pt-4">
            {again && <Button disabled={Boolean(step)} onClick={() => again(d)}><RefreshCw className={cn(step && "animate-spin")} />Reanalyse</Button>}
            {h.url && <><Button asChild variant="outline" className="bg-card"><a href={h.url} target="_blank" rel="noreferrer"><ExternalLink />Open in Telegram</a></Button><Button variant="outline" className="bg-card" onClick={() => copyText(h.url!, "Link copied")}><Copy />Copy link</Button></>}
            <p role="status" className="text-[13px] text-muted-foreground">{step || (at ? `Last compared ${formatDateTime(at)}` : "")}</p>
          </footer>
        </div>
      </SheetContent>
    </Sheet>
  );
}
