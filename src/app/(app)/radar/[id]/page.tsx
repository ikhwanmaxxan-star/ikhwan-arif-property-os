import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { BuyersWhoFit } from "@/components/matching/buyers-who-fit";
import { AddMarketPrice } from "@/components/radar/market-import";
import { FlipCalculator } from "@/components/radar/flip-calculator";
import { RadarRefresher } from "@/components/radar/refresher";
import { DetailList, PageHeader, Panel, StatusBadge } from "@/components/shared/display";
import { Button } from "@/components/ui/button";
import { readCosts } from "@/lib/flip";
import { formatDate, formatNumber, formatRM } from "@/lib/format";
import { today } from "@/lib/market";
import { because, FREE_SITES, gapText, missing, SOURCE_LABEL, type Valuation } from "@/lib/radar";
import { getProfile, requireUser } from "@/lib/supabase/server";
import { uuid } from "@/lib/validation";
import type { Database } from "@/lib/database.types";

export const metadata: Metadata = { title: "Price comparison" };
type Comparable = Database["public"]["Functions"]["comparables"]["Returns"][number];

function Compared({ source, v, rows, price }: { source: keyof typeof SOURCE_LABEL; v: Valuation | null; rows: Comparable[]; price: number }) {
  return (
    <Panel title={SOURCE_LABEL[source]} action={v?.confidence && <StatusBadge value={`${v.confidence} confidence`} />}>
      {v?.value != null ? <>
        <p className="text-xl font-semibold tabular-nums">{formatRM(v.value)}</p>
        <p className="mt-1 text-sm">{v.discount ? `The asking price of ${formatRM(price)} is ${gapText(v.discount)} this.` : "The asking price is the same as this."}</p>
        <p className="mt-1 text-sm text-muted-foreground">Usual range {formatRM(v.low)} to {formatRM(v.high)}. {because(v)}. Latest: {formatDate(v.latest)}.</p>
      </> : <p className="text-sm text-muted-foreground">{missing(v)}</p>}
      {rows.length > 0 && (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[36rem] text-sm">
            <caption className="sr-only">Similar prices: {SOURCE_LABEL[source]}</caption>
            <thead><tr className="border-b text-left text-xs text-muted-foreground [&>th]:py-2 [&>th]:pr-3 [&>th]:font-medium"><th>Property</th><th>Date</th><th>Size</th><th className="text-right">Price</th><th className="pr-0! text-right">For this size</th></tr></thead>
            <tbody className="divide-y">{rows.map((r) => (
              <tr key={r.id} className="align-top [&>td]:py-2.5 [&>td]:pr-3">
                <td><span className="font-medium">{r.scheme ?? r.area ?? "Not named"}</span><span className="block text-[13px] text-muted-foreground">{[r.category, r.road, r.tenure, r.floor_level && `level ${r.floor_level}`].filter(Boolean).join(", ")}</span>
                  <span className="block text-[13px] text-muted-foreground">{r.source_url ? <a href={r.source_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-brand hover:underline">{r.source_name}<ExternalLink className="size-3" /></a> : r.source_name}</span></td>
                <td className="whitespace-nowrap">{formatDate(r.dated)}</td>
                <td className="whitespace-nowrap">{(r.basis === "Land" ? r.land_sqft : r.built_up_sqft) ? formatNumber(Math.round((r.basis === "Land" ? r.land_sqft : r.built_up_sqft)!), "sqft") : "–"}</td>
                <td className="text-right whitespace-nowrap tabular-nums">{formatRM(r.price)}</td><td className="pr-0! text-right whitespace-nowrap tabular-nums">{formatRM(r.adjusted)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

export default async function RadarListing({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!uuid.safeParse(id).success) notFound();
  const { supabase } = await requireUser();
  const [profile, listing, watched, values, sales, asking] = await Promise.all([
    getProfile(), supabase.from("master_listings").select("*").eq("id", id).maybeSingle(), supabase.from("radar_listings").select("id").eq("id", id).maybeSingle(), supabase.from("valuations").select("*").eq("listing_id", id),
    supabase.rpc("comparables", { p_listing: id, p_source: "Transaction" }), supabase.rpc("comparables", { p_listing: id, p_source: "Asking" }),
  ]);
  const error = [listing, watched, values, sales, asking].find((r) => r.error)?.error;
  if (error) throw new Error(error.message);
  const l = listing.data;
  if (!l || !l.asking_price) notFound();
  const of = (s: string) => values.data!.find((v) => v.source === s) ?? null, sale = of("Transaction"), ask = of("Asking");
  return (
    <>
      <PageHeader title={l.title} description={<span className="flex flex-wrap items-center gap-2"><span className="font-mono text-xs">{l.code}</span><span>{[l.project_name, l.area ?? l.city, l.state].filter(Boolean).join(", ") || "Location unknown"}</span>{l.offer && <StatusBadge value={l.offer} />}</span>}>
        <Button asChild variant="outline" className="bg-card"><Link href="/radar">BMV Radar</Link></Button>
        <Button asChild><Link href={l.property_id ? `/properties/${l.property_id}` : `/master/${l.id}`}>Open listing</Link></Button>
      </PageHeader>
      {watched.data ? !values.data!.length && <RadarRefresher /> : <p className="mb-5 rounded-lg bg-warn-soft px-4 py-3 text-sm text-warn">This listing is outside the radar: it is sold or archived, is farm land, or is not in Kuala Lumpur, Selangor or Negeri Sembilan.</p>}
      <div className="space-y-5">
        <Panel><DetailList blank="Unknown" className="sm:grid-cols-3 lg:grid-cols-6" items={[["Asking price", formatRM(l.asking_price)], ["Type", l.category], ["Land size", formatNumber(l.land_sqft, "sqft")], ["Built-up", formatNumber(l.built_up_sqft, "sqft")], ["Tenure", l.tenure], ["Renovation", l.renovation]]} /></Panel>
        <BuyersWhoFit listing={{ ...l, bmv: sale?.discount }} />
        <Compared source="Transaction" v={sale} rows={sales.data!} price={l.asking_price} />
        <Compared source="Asking" v={ask} rows={asking.data!} price={l.asking_price} />
        <Panel title="Check more prices for free">
          <p className="mb-3 text-sm text-muted-foreground">Each button searches one site for this property. Three or more prices for a similar size give an average here.</p>
          <div className="flex flex-wrap gap-2">{FREE_SITES.map((s) => <Button key={s.name} asChild size="sm" variant="outline" className="bg-card"><a href={`https://www.google.com/search?q=${encodeURIComponent(`site:${s.host} ${[l.project_name, l.area ?? l.city, l.project_name ? null : l.category].filter(Boolean).join(" ")}`)}`} target="_blank" rel="noopener noreferrer">{s.name}<span className="font-normal text-muted-foreground">{s.kind}</span><ExternalLink /></a></Button>)}</div>
        </Panel>
        {!profile.demo_mode && <AddMarketPrice today={today()} title="Add a price you found" from={{ category: l.category ?? undefined, scheme: l.project_name ?? undefined, area: l.area ?? l.city ?? undefined, state: l.state ?? undefined, tenure: l.tenure ?? undefined, built_up_sqft: l.built_up_sqft?.toString(), land_sqft: l.land_sqft?.toString() }} />}
        <Panel title="Flipping costs and profit"><FlipCalculator key={`${sale?.value}|${ask?.value}`} price={l.asking_price} value={sale?.value ?? ask?.value ?? null} basis={sale?.value ? "Transaction" : ask?.value ? "Asking" : null} costs={readCosts(profile.flip_costs, profile)} /></Panel>
        <p className="text-xs text-muted-foreground">The estimate is the middle of the similar prices, adjusted for size. It does not see condition, renovation, facing or tenants. Ask a registered valuer before you buy.</p>
      </div>
    </>
  );
}
