import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { Contact, CopyCheck, ListPlus, SearchX, Send, Upload } from "lucide-react";
import { PriceCheck } from "@/components/grades/price-check";
import { BoardLink, OwnChannel } from "@/components/master/own-channel";
import { MasterFilters, type MasterOptions } from "@/components/master/master-filters";
import { MasterCards, MasterCompact, MasterTable } from "@/components/master/master-results";
import { MasterSearchBar, SaveSearchButton, SearchShortcuts } from "@/components/master/search-bar";
import { EmptyState, PageHeader, Pagination } from "@/components/shared/display";
import { FilterProvider, FilterResults } from "@/components/shared/filters";
import { Button } from "@/components/ui/button";
import { getSearches, MASTER_TABS, searchMaster } from "@/lib/master";
import { PAGE_SIZE, param, type Params } from "@/lib/queries";
import { getProfile, requireUser } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Smart Search" };

export default async function MasterPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const { supabase } = await requireUser();
  const [result, options, stats, searches, channels, board, me, h] = await Promise.all([searchMaster(params), supabase.rpc("master_filter_options"), supabase.rpc("master_stats"), getSearches(),
    supabase.from("telegram_channels").select("id, title, own, read_at, read_to, read_from").eq("status", "Allowed").not("username", "is", null).order("created_at"), supabase.from("board_links").select("token, active").maybeSingle(), getProfile(), headers()]);
  const failed = options.error ?? stats.error ?? channels.error ?? board.error;
  if (failed) throw new Error(failed.message);
  const mine = channels.data!.find((c) => c.own) ?? null, address = board.data && `${h.get("x-forwarded-proto") ?? "http"}://${h.get("x-forwarded-host") ?? h.get("host")}/listings/${board.data.token}`;
  const { rows, count, fuzzy, page, understood } = result;
  const s = stats.data as unknown as Record<string, number>;
  const q = param(params, "q"), tab = param(params, "tab"), view = param(params, "view");
  const used = Object.keys(params).filter((k) => !["view", "page", "sort"].includes(k) && param(params, k));
  const query = new URLSearchParams(Object.entries(params).flatMap(([k, v]) => (typeof v === "string" && v && !["page", "view"].includes(k) ? [[k, v]] : []))).toString();
  const tabHref = (t: string) => { const u = new URLSearchParams(query); u.delete("tab"); if (t) u.set("tab", t); if (view) u.set("view", view); return `/master?${u}`; };
  const add = (
    <>
      <Button asChild variant="outline" className="bg-card"><Link href="/master/import"><Upload />Import</Link></Button>
      <Button asChild variant="outline" className="bg-card"><Link href="/master/telegram"><Send />Telegram</Link></Button>
      <Button asChild variant="outline" className="bg-card"><Link href="/master/agents"><Contact />Agents</Link></Button>
      {s.duplicates > 0 && <Button asChild variant="outline" className="bg-card"><Link href="/master/duplicates"><CopyCheck />Duplicates ({s.duplicates.toLocaleString()})</Link></Button>}
      <Button asChild><Link href="/master/new"><ListPlus />Add listing</Link></Button>
    </>
  );
  const cards = [
    ["Total listings", s.total, ""], ["Posted today", s.today, "days=1"], ["This week", s.week, "tab=new"], ["Available", s.available, "availability=Available"],
    ["To verify", s.due, "tab=due"], ["COA allowed", s.coa, "coa_status=COA Allowed"], ["Ready to advertise", s.ready, "tab=ready"], ["Price reduced", s.dropped, "tab=drops"],
  ] as const;
  return (
    <FilterProvider>
      <PageHeader title="Smart Search" description="Every listing you have saved, in one place.">{add}</PageHeader>
      <MasterSearchBar q={q} />
      {q && <Link href={`/telegram?${new URLSearchParams({ q })}`} className="mt-3 inline-flex items-center gap-2 text-sm font-medium text-brand hover:underline"><Send className="size-4" />Search the same words in Telegram</Link>}
      {used.length === 0 && (
        <>
          <SearchShortcuts {...searches} examples={s.total > 0} />
          {!me.demo_mode && <section aria-label="My channel" className="mt-5 grid gap-6 rounded-xl border bg-card p-5 lg:grid-cols-2">
            <OwnChannel channel={mine} choices={channels.data!} scope={me.is_owner ? "" : me.id} />
            {mine && <BoardLink url={address} active={board.data?.active ?? false} />}
          </section>}
          <dl className="mt-5 grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-4 xl:grid-cols-8">
            {cards.map(([label, value, to]) => (
              <Link key={label} href={`/master?${to}`} className="flex flex-col justify-between gap-1 bg-popover/85 px-4 py-3 hover:bg-accent">
                <dt className="text-xs text-muted-foreground">{label}</dt><dd className="text-xl font-semibold tabular-nums">{value.toLocaleString()}</dd>
              </Link>
            ))}
          </dl>
        </>
      )}
      {q && !me.demo_mode && <div className="mt-4 empty:hidden"><PriceCheck q={q.slice(0, 200)} /></div>}
      <nav aria-label="Listing groups" className="mt-4 flex gap-1 overflow-x-auto border-b">
        {MASTER_TABS.map(([t, label]) => (
          <Link key={label} href={tabHref(t)} scroll={false} aria-current={tab === t ? "page" : undefined}
            className={cn("shrink-0 border-b-2 border-transparent px-3 py-2 text-sm text-muted-foreground hover:text-foreground", tab === t && "border-brand font-medium text-foreground")}>{label}{(["review", "waiting", "ready", "advertised"] as string[]).includes(t) && s[t] > 0 && ` (${s[t].toLocaleString()})`}</Link>
        ))}
      </nav>
      {(s.total > 0 || used.length > 0) && <MasterFilters options={options.data as unknown as MasterOptions} />}
      <FilterResults>
        {used.length > 0 && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold" role="status">{count.toLocaleString()} {count === 1 ? "listing" : "listings"} found</p>
              {understood.length > 0 && <p className="mt-0.5 text-[13px] break-words text-muted-foreground">Searched for: {understood.join(" · ")}</p>}
              {fuzzy && count > 0 && <p className="mt-0.5 text-[13px] text-warn">No exact match, so these are close spellings.</p>}
            </div>
            <SaveSearchButton query={query} suggested={q.slice(0, 80)} />
          </div>
        )}
        {!rows.length ? (
          used.length || page > 1 ? <EmptyState icon={SearchX} title="No listings match" description="Try fewer words or a wider price. Listings that do not state a price, size or room count are left out when you search by it." />
            : <EmptyState icon={ListPlus} title="Your Master List is empty" description="Paste in one listing, or import many at once from Excel, CSV or copied messages.">{add}</EmptyState>
        ) : view === "cards" ? <MasterCards rows={rows} /> : view === "compact" ? <MasterCompact rows={rows} /> : (
          <><MasterTable rows={rows} className="max-md:hidden" /><MasterCompact rows={rows} className="md:hidden" /></>
        )}
        <Pagination page={page} count={count} size={PAGE_SIZE} params={params} base="/master" />
      </FilterResults>
    </FilterProvider>
  );
}
