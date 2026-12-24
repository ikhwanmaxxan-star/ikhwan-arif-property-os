import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink, FlaskConical } from "lucide-react";
import { DemoButton } from "@/components/layout/top-bar";
import { AddMarketPrice, DeleteMarketImport, MarketImport } from "@/components/radar/market-import";
import { DeleteMarketPrice } from "@/components/radar/delete-price";
import { OfficialSales } from "@/components/radar/official-sales";
import { EmptyState, PageHeader, Panel } from "@/components/shared/display";
import { Button } from "@/components/ui/button";
import { formatDate, formatDateTime, formatRM } from "@/lib/format";
import { today } from "@/lib/market";
import { NAPIC_NAME, NAPIC_PAGE } from "@/lib/napic";
import { SOURCE_LABEL } from "@/lib/radar";
import { getProfile, requireUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Market data" };
export const maxDuration = 300; // copying a state's sales from NAPIC

export default async function MarketDataPage() {
  const { supabase } = await requireUser();
  const profile = await getProfile();
  if (profile.demo_mode) return <><PageHeader title="Market data" /><EmptyState icon={FlaskConical} title="Market data is added in Live Mode" description="Your real prices are kept apart from the fictional ones."><DemoButton on={false} label="Switch to Live Mode" /></EmptyState></>;
  const [jobs, typed, sales, asking, official] = await Promise.all([
    supabase.from("import_jobs").select("id, file_name, source_channel, added, repeated, created_at").eq("kind", "Market Data").neq("source_channel", NAPIC_NAME).order("created_at", { ascending: false }).limit(50),
    supabase.from("market_records").select("id, source, source_name, scheme, area, category, price, dated").is("import_id", null).order("created_at", { ascending: false }).limit(50),
    supabase.from("market_records").select("id", { count: "exact", head: true }).eq("source", "Transaction"), supabase.from("market_records").select("id", { count: "exact", head: true }).eq("source", "Asking"),
    supabase.from("market_official").select("records, synced_at").maybeSingle(),
  ]);
  const error = [jobs, typed, sales, asking, official].find((r) => r.error)?.error;
  if (error) throw new Error(error.message);
  const day = today();
  return (
    <>
      <PageHeader title="Market data" description={`${(sales.count ?? 0).toLocaleString()} completed sales and ${(asking.count ?? 0).toLocaleString()} portal asking prices. The two are always compared separately.`}><Button asChild variant="outline" className="bg-card"><Link href="/radar">BMV Radar</Link></Button></PageHeader>
      <div className="space-y-5">
        <Panel title="Completed sales from NAPIC">
          <p className="text-sm">{official.data ? `${official.data.records.toLocaleString()} home sales from the last three years in Kuala Lumpur, Selangor and Negeri Sembilan, copied ${formatDateTime(official.data.synced_at)}. The app looks for newer sales once a day when you open the radar.` : "Home sales from the last three years in Kuala Lumpur, Selangor and Negeri Sembilan, published for free by the government."} <a href={NAPIC_PAGE} target="_blank" rel="noopener noreferrer" className="font-medium text-brand hover:underline">See the source<ExternalLink className="ml-1 inline size-3" /></a></p>
          {profile.is_owner && <div className="mt-4"><OfficialSales label={official.data ? "Check for newer sales" : "Get sales from NAPIC"} /></div>}
          <p className="mt-4 text-sm text-muted-foreground">This covers homes only. For shops, offices, factories and land, import a file or add prices one at a time below. The app does not collect from PropertyGuru or iProperty by itself, because they forbid it.</p>
        </Panel>
        <MarketImport today={day} />
        <AddMarketPrice today={day} />
        {jobs.data!.length > 0 && <Panel title="Imported files"><ul className="divide-y">{jobs.data!.map((j) => (
          <li key={j.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3 text-sm first:pt-0 last:pb-0"><div className="min-w-0"><p className="truncate font-medium">{j.file_name}</p><p className="text-[13px] text-muted-foreground">{[formatDateTime(j.created_at), j.source_channel, `${j.added.toLocaleString()} added`, j.repeated > 0 && `${j.repeated.toLocaleString()} already recorded`].filter(Boolean).join(", ")}</p></div><DeleteMarketImport id={j.id} name={j.file_name} added={j.added} /></li>
        ))}</ul></Panel>}
        {typed.data!.length > 0 && <Panel title="Prices you typed in"><ul className="divide-y">{typed.data!.map((r) => (
          <li key={r.id} className="flex items-center justify-between gap-3 py-3 text-sm first:pt-0 last:pb-0"><div className="min-w-0"><p className="truncate font-medium">{r.scheme ?? r.area}, {formatRM(r.price)}</p><p className="text-[13px] text-muted-foreground">{[SOURCE_LABEL[r.source as keyof typeof SOURCE_LABEL], r.source_name, r.category, formatDate(r.dated)].join(", ")}</p></div><DeleteMarketPrice id={r.id} /></li>
        ))}</ul></Panel>}
      </div>
    </>
  );
}
