import { formatDate, formatRM } from "@/lib/format";
import type { Analysis } from "@/lib/grading";
import { cn } from "@/lib/utils";

const short = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(2).replace(/\.?0+$/, "")}M` : `${Math.round(n / 1000)}k`);
const Figure = ({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) => (
  <figure className="min-w-0 rounded-xl border bg-card p-4"><figcaption className="mb-3 text-sm font-semibold">{title}{note && <span className="mt-0.5 block text-[13px] font-normal text-muted-foreground">{note}</span>}</figcaption>{children}</figure>
);

/** This home beside each reference price. One neutral colour for the references, so the home itself stands out. */
export function PriceBars({ price, a }: { price: number; a: Analysis }) {
  const rows: [string, number | undefined][] = [["This home", price], ["Transaction value", a.sale?.value], ["Average advertised", a.ask?.average], ["Median advertised", a.ask?.median]];
  const known = rows.filter((r): r is [string, number] => r[1] !== undefined), top = Math.max(...known.map((r) => r[1]));
  if (known.length < 2) return null;
  return (
    <Figure title="This home against the market">
      <dl className="space-y-2.5">{known.map(([k, v], i) => (
        <div key={k} className="grid grid-cols-[8.5rem_1fr] items-center gap-3 text-[13px] max-sm:grid-cols-1 max-sm:gap-1" title={`${k}: ${formatRM(Math.round(v))}`}>
          <dt className="text-muted-foreground">{k}</dt>
          <dd className="flex items-center gap-2"><span className={cn("h-4 rounded-r", i ? "bg-muted-foreground/45" : "bg-brand")} style={{ width: `${(v / top) * 70}%` }} /><span className="font-medium whitespace-nowrap tabular-nums">{formatRM(Math.round(v))}</span></dd>
        </div>
      ))}</dl>
    </Figure>
  );
}

const W = 520, H = 170, L = 8, R = 8, B = 24, T = 22;
/** How many competing ads ask each price, and where this home stands. */
export function PriceSpread({ price, a }: { price: number; a: Analysis }) {
  const p = a.ads.map((x) => x.price);
  if (p.length < 3) return null;
  const lo = Math.min(price, ...p), hi = Math.max(price, ...p), step = [1000, 2000, 5000, 10_000, 20_000, 50_000, 100_000, 200_000, 500_000, 1e6, 5e6].find((s) => (hi - lo) / s <= 9) ?? 1e7;
  const from = Math.floor(lo / step) * step, n = Math.floor((hi - from) / step) + 1, bins = Array.from({ length: n }, (_, i) => p.filter((x) => Math.min(n - 1, Math.floor((x - from) / step)) === i).length), top = Math.max(...bins);
  const w = (W - L - R) / n, x = (v: number) => L + ((v - from) / step) * w, y = (c: number) => H - B - (c / top) * (H - B - T), me = x(price);
  return (
    <Figure title="Where the competing ads are priced" note={`${p.length} ads. The line is this home at ${formatRM(price)}.`}>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Prices of ${p.length} competing ads from ${formatRM(Math.min(...p))} to ${formatRM(Math.max(...p))}. This home is ${formatRM(price)}.`}>
        <line x1={L} x2={W - R} y1={H - B} y2={H - B} className="stroke-border" />
        {bins.map((c, i) => <g key={i}><title>{`${formatRM(from + i * step)} to ${formatRM(from + (i + 1) * step)}: ${c} ${c === 1 ? "ad" : "ads"}`}</title><rect x={L + i * w} y={T} width={w} height={H - B - T} className="fill-transparent" />{c > 0 && <><rect x={L + i * w + 1} y={y(c)} width={Math.max(2, w - 2)} height={H - B - y(c)} rx={3} className="fill-muted-foreground/45" /><text x={L + (i + 0.5) * w} y={y(c) - 5} textAnchor="middle" className="fill-muted-foreground text-[11px]">{c}</text></>}</g>)}
        {Array.from({ length: n }, (_, i) => i).filter((i) => i % Math.ceil(n / 5) === 0).map((i) => <text key={i} x={L + i * w} y={H - 7} className="fill-muted-foreground text-[11px]" textAnchor={i ? "middle" : "start"}>{short(from + i * step)}</text>)}
        <line x1={me} x2={me} y1={T - 8} y2={H - B} className="stroke-brand" strokeWidth={2} />
        <text x={Math.min(W - 34, Math.max(34, me))} y={11} textAnchor="middle" className="fill-foreground text-[11px] font-semibold">This home</text>
      </svg>
    </Figure>
  );
}

/** Completed sales by date. The price per sqft lets homes of slightly different sizes share one line. */
export function SalesTrend({ price, a }: { price: number; a: Analysis }) {
  const s = a.sales.filter((x) => x.psf !== null).map((x) => ({ ...x, at: Date.parse(x.dated), psf: x.psf! }));
  if (s.length < 3 || new Set(s.map((x) => x.at)).size < 2) return null;
  const mine = a.psf, all = [...s.map((x) => x.psf), ...(mine ? [mine] : [])], lo = Math.min(...all), hi = Math.max(...all), pad = (hi - lo) * 0.1 || 10, a0 = Math.min(...s.map((x) => x.at)), a1 = Math.max(...s.map((x) => x.at));
  const x = (t: number) => 44 + ((t - a0) / (a1 - a0)) * (W - 44 - 14), y = (v: number) => T + ((hi + pad - v) / (hi - lo + 2 * pad)) * (H - B - T);
  return (
    <Figure title="Completed sales over time" note={`Price per sqft of each sale.${mine ? ` The dashed line is this home at RM${Math.round(mine).toLocaleString("en-MY")} psf.` : ""}`}>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`${s.length} completed sales between ${formatDate(s.at(-1)!.dated)} and ${formatDate(s[0].dated)}, against an asking price of ${formatRM(price)}`}>
        {[lo, (lo + hi) / 2, hi].map((v) => <g key={v}><line x1={44} x2={W - 14} y1={y(v)} y2={y(v)} className="stroke-border" /><text x={38} y={y(v) + 4} textAnchor="end" className="fill-muted-foreground text-[11px]">{Math.round(v).toLocaleString("en-MY")}</text></g>)}
        {mine && <line x1={44} x2={W - 14} y1={y(mine)} y2={y(mine)} className="stroke-brand" strokeWidth={2} strokeDasharray="6 5" />}
        {s.map((p, i) => <g key={i}><title>{`${formatDate(p.dated)}: ${formatRM(p.price)}, RM${Math.round(p.psf).toLocaleString("en-MY")} psf`}</title><circle cx={x(p.at)} cy={y(p.psf)} r={11} className="fill-transparent" /><circle cx={x(p.at)} cy={y(p.psf)} r={4.5} className="fill-muted-foreground stroke-background" strokeWidth={1.5} /></g>)}
        <text x={44} y={H - 6} className="fill-muted-foreground text-[11px]">{formatDate(new Date(a0).toISOString().slice(0, 10))}</text><text x={W - 14} y={H - 6} textAnchor="end" className="fill-muted-foreground text-[11px]">{formatDate(new Date(a1).toISOString().slice(0, 10))}</text>
      </svg>
    </Figure>
  );
}
