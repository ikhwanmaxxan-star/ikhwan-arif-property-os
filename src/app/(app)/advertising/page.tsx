import type { Metadata } from "next";
import Link from "next/link";
import { FileText, Megaphone } from "lucide-react";
import { AdDialog, AdNote, type AdRecord } from "@/components/advertising/ads";
import { EmptyState, PageHeader, Pagination, StatusBadge } from "@/components/shared/display";
import { Button } from "@/components/ui/button";
import type { AdPlatform } from "@/lib/constants";
import { PAGE_SIZE, pageOf, param, type Params } from "@/lib/queries";
import { priceLabel } from "@/lib/share";
import { requireUser } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Advertising" };
const TABS = [["", "Needs attention"], ["todo", "To post"], ["live", "Published"], ["ended", "Ended"]] as const;
type Row = AdRecord & { listing_id: string; code: string; title: string; area: string | null; state: string | null; transaction_type: string; asking_price: number | null; rental_price: number | null };

export default async function AdvertisingPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const { supabase } = await requireUser();
  const page = pageOf(params), tab = TABS.some(([t]) => t === param(params, "tab")) ? param(params, "tab") : "";
  const query = (t: string, head: boolean) => {
    const q = supabase.from("advertising_view").select("*", { count: "exact", head });
    return t === "todo" ? q.eq("effective_status", "Ready to Advertise") : t === "live" ? q.eq("effective_status", "Published")
      : t === "ended" ? q.in("effective_status", ["Expired", "Removed"]) : q.not("attention", "eq", "{}");
  };
  const [list, stats, ...counts] = await Promise.all([
    query(tab, false).order("updated_at", { ascending: false }).order("id").range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1),
    supabase.rpc("master_stats"), ...TABS.map(([t]) => query(t, true)),
  ]);
  if ((list.error && list.error.code !== "PGRST103") || stats.error) throw new Error((list.error ?? stats.error)!.message);
  const rows = (list.data ?? []) as unknown as Row[];
  const ready = (stats.data as unknown as Record<string, number>).ready;
  return (
    <>
      <PageHeader title="Advertising" description="Your record of every ad. Nothing is posted from here.">
        <Button asChild variant="outline" className="bg-card"><Link href="/advertising/templates"><FileText />Templates</Link></Button>
        <Button asChild><Link href="/master?tab=ready"><Megaphone />Ready to advertise ({ready.toLocaleString()})</Link></Button>
      </PageHeader>
      <nav aria-label="Ad groups" className="mb-4 flex gap-1 overflow-x-auto border-b">
        {TABS.map(([t, label], i) => (
          <Link key={label} href={t ? `/advertising?tab=${t}` : "/advertising"} aria-current={tab === t ? "page" : undefined}
            className={cn("shrink-0 border-b-2 border-transparent px-3 py-2 text-sm text-muted-foreground hover:text-foreground", tab === t && "border-brand font-medium text-foreground")}>{label}{counts[i].count ? ` (${counts[i].count.toLocaleString()})` : ""}</Link>
        ))}
      </nav>
      {!rows.length ? <EmptyState icon={Megaphone} title={tab ? "No ads here" : "Nothing needs attention"} description={tab ? "Open a listing, choose Advertise, then update the platform." : "An ad appears here when its unit is sold, its price changes, or it expires."} /> : (
        <ul className="divide-y overflow-hidden rounded-xl border bg-card">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-wrap items-start gap-x-4 gap-y-2 px-4 py-3">
              <div className="min-w-0 flex-1 basis-60">
                <Link href={`/master/${r.listing_id}/advertise`} className="block truncate text-sm font-semibold hover:underline">{r.title}</Link>
                <p className="truncate text-[13px] text-muted-foreground">{[r.code, r.area ?? r.state, priceLabel(r)].filter(Boolean).join(" · ")}</p>
                <div className="mt-1"><AdNote record={r} /></div>
              </div>
              <div className="flex items-center gap-2"><span className="text-sm font-medium">{r.platform}</span><StatusBadge value={r.effective_status} /><AdDialog listing={r.listing_id} platform={r.platform as AdPlatform} record={r} /></div>
            </li>
          ))}
        </ul>
      )}
      <Pagination page={page} count={list.count ?? 0} size={PAGE_SIZE} params={params} base="/advertising" />
    </>
  );
}
