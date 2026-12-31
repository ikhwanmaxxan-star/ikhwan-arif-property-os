import type { Metadata } from "next";
import Link from "next/link";
import { Check, CircleHelp, ExternalLink, Handshake, X } from "lucide-react";
import { DealSteps } from "@/components/deals/controls";
import { DealRefresher } from "@/components/deals/refresher";
import { WhatsAppDialog } from "@/components/deals/whatsapp-dialog";
import { EmptyState, PageHeader, Pagination, StatusBadge } from "@/components/shared/display";
import { Button } from "@/components/ui/button";
import { reqText, REQ_LABEL, scoreListing, type Candidate, type Criteria } from "@/lib/buyer";
import { buyerSummary } from "@/lib/buyer-share";
import { formatDate, formatRM } from "@/lib/format";
import { pageOf, param, type Params } from "@/lib/queries";
import { priceLabel } from "@/lib/share";
import { getProfile, requireUser } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { fillWa, requirementText, WA_DEFAULTS } from "@/lib/wa-templates";
import { criteriaSchema } from "@/lib/validation";

export const metadata: Metadata = { title: "Deal Matcher" };
const SIZE = 20;
const TABS = [["all", "All Matches"], ["excellent", "Excellent Matches"], ["mine", "My Buyer Matches"], ["coagency", "Co-Agency Opportunities"], ["verify", "Needs Verification"], ["saved", "Saved Opportunities"], ["contacted", "Contacted"], ["closed", "Closed"]] as const;
const MARK = { yes: [Check, "text-ok", "Yes:"], no: [X, "text-bad", "No:"], unknown: [CircleHelp, "text-warn", "Unknown:"] } as const;

type Deal = {
  id: string; status: string; created_at: string; criteria: Criteria | null; listing: Candidate;
  lead: { id: string; name: string; phone: string; whatsapp: string | null } | null;
  wanted: { id: string; message: string; phone: string | null; channel: string | null; url: string | null; posted_on: string | null } | null;
};
const Source = ({ name, url, day }: { name: string | null; url: string | null; day: string | null }) => (
  <p className="mt-3 text-[13px] text-muted-foreground">{url ? <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-brand hover:underline">{name ?? "Original message"}<ExternalLink className="size-3" /></a> : name ?? "Source unknown"}{day && `, ${formatDate(day)}`}</p>
);

function DealCard({ d, criteria: c, me, waListing, waBuyer }: { d: Deal; criteria: Criteria; me: string; waListing: string; waBuyer: string }) {
  const l = d.listing, m = scoreListing(l, c), label = m.group === "excellent" ? "Excellent" : m.group === "good" ? "Good" : m.group === "verify" ? "Needs verification" : "Partial";
  const price = c.txn === "For Rent" ? l.rental_price : l.asking_price, budget = c.reqs.find((r) => r.key === "price_max")?.value as number | undefined;
  const gap = price != null && budget != null ? budget - price : null;
  const buyerPhone = d.lead ? d.lead.whatsapp || d.lead.phone : d.wanted?.phone;
  const place = [...new Set([l.project_name, l.area ?? l.city, l.state].filter(Boolean))].join(", ");
  return (
    <li className="rounded-xl border bg-card shadow-soft" data-deal={d.id}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b px-5 py-3">
        <span className={cn("rounded-full px-2.5 py-1 text-xs font-bold", m.group === "excellent" || m.group === "good" ? "bg-brand text-primary-foreground" : "bg-warn-soft text-warn")}>{m.score}% match</span>
        <span className="text-sm font-medium">{label}</span>
        <span className="text-sm text-muted-foreground">{d.lead ? "Your buyer" : "Another agent's buyer"}</span>
        {d.status !== "New" && <StatusBadge value={d.status} className="ml-auto" />}
      </div>
      <div className="grid gap-px bg-border md:grid-cols-2">
        <section className="min-w-0 bg-popover/85 p-5">
          <h2 className="font-semibold break-words"><Link href={l.property_id ? `/properties/${l.property_id}` : `/master/${l.id}`} className="hover:underline">{l.title}</Link></h2>
          <p className="mt-0.5 text-sm text-muted-foreground">{place || "Location unknown"}</p>
          <p className="mt-2 text-lg font-bold tabular-nums">{priceLabel(l) === "–" ? "Price unknown" : priceLabel(l)}</p>
          {gap != null && <p className="text-sm text-muted-foreground">{gap > 0 ? `${formatRM(gap)} below the budget` : gap < 0 ? `${formatRM(-gap)} above the budget` : "Exactly on the budget"}</p>}
          <p className="mt-2 text-sm">{[l.category ?? "Type unknown", l.bedrooms != null ? `${l.bedrooms} bedrooms` : "bedrooms unknown", l.bathrooms != null && `${l.bathrooms} bathrooms`, l.tenure ?? "tenure unknown", l.bumi_status ?? "lot status unknown"].filter(Boolean).join(", ")}</p>
          {!l.property_id && <p className="mt-2 text-[13px] text-muted-foreground">{l.coa_status === "COA Allowed" ? "The advertisement says co-agency is welcome. Confirm it with the agent." : l.coa_status === "No COA" ? "The advertisement says no co-agency." : "Co-agency not confirmed. Ask the agent first."}</p>}
          {l.offer && <StatusBadge value={l.offer} className="mt-2" />}
          <Source name={l.property_id ? "Your own listing" : l.source_channel} url={l.source_url} day={l.posted_on} />
        </section>
        <section className="min-w-0 bg-popover/85 p-5">
          <h2 className="font-semibold break-words">{d.lead ? <Link href={`/leads/${d.lead.id}`} className="hover:underline">{d.lead.name}</Link> : "Buyer's requirements"}</h2>
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">{c.reqs.filter((r) => r.level !== "ignore").map((r) => <div key={r.key} className="contents"><dt className="text-muted-foreground">{REQ_LABEL[r.key]}</dt><dd className="min-w-0 break-words">{reqText(r)}{r.level === "prefer" && <span className="text-muted-foreground"> (preferred)</span>}</dd></div>)}</dl>
          {d.wanted && <details className="mt-3 text-sm"><summary className="cursor-pointer font-medium text-brand">Read the whole post</summary><p className="mt-2 max-h-60 overflow-y-auto rounded-lg bg-muted/60 p-3 break-words whitespace-pre-line">{d.wanted.message}</p></details>}
          {d.wanted && <Source name={d.wanted.channel} url={d.wanted.url} day={d.wanted.posted_on} />}
        </section>
      </div>
      <ul className="grid gap-x-6 gap-y-1 border-t px-5 py-4 text-[13px] sm:grid-cols-2 lg:grid-cols-3">
        {m.lines.map((x) => { const [Icon, tone, word] = MARK[x.state]; return <li key={x.text} className="flex items-start gap-1.5"><Icon className={cn("mt-0.5 size-3.5 shrink-0", tone)} /><span className="sr-only">{word}</span>{x.text}</li>; })}
      </ul>
      <div className="flex flex-wrap items-center gap-2 border-t px-4 py-3">
        {!l.property_id && (l.agent_phone ? <WhatsAppDialog label="Contact listing agent" to={l.agent_name ?? "the listing agent"} phone={l.agent_phone} asks={l.id} text={fillWa(waListing, { property: l.title, price: priceLabel(l) === "–" ? null : priceLabel(l), area: place, link: l.source_url, me })} />
          : <span className="px-1 text-[13px] text-muted-foreground">Listing agent&apos;s number not stated. Open the original message.</span>)}
        {buyerPhone ? <WhatsAppDialog label={d.lead ? "Contact buyer" : "Contact buyer's agent"} to={d.lead?.name ?? "the buyer's agent"} phone={buyerPhone} text={d.lead ? buyerSummary([l], c.txn, me) : fillWa(waBuyer, { requirement: requirementText(c), link: d.wanted?.url, me })} />
          : <span className="px-1 text-[13px] text-muted-foreground">Buyer&apos;s agent did not state a number. Open the original post.</span>}
        <div className="flex flex-wrap sm:ml-auto"><DealSteps id={d.id} status={d.status} /></div>
      </div>
    </li>
  );
}

export default async function DealsPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams, page = pageOf(params);
  const tab = TABS.find(([k]) => k === param(params, "tab"))?.[0] ?? "all";
  const { supabase } = await requireUser();
  const [profile, result] = await Promise.all([getProfile(), supabase.rpc("deal_page", { p_tab: tab, p_limit: SIZE, p_offset: (page - 1) * SIZE })]);
  if (result.error) throw new Error(result.error.message);
  const { counts, rows } = result.data as unknown as { counts: Record<string, number>; rows: Deal[] };
  const sold = rows.length ? await supabase.from("valuations").select("listing_id, discount").eq("source", "Transaction").in("listing_id", rows.map((d) => d.listing.id)) : { data: [], error: null };
  if (sold.error) throw new Error(sold.error.message);
  for (const d of rows) d.listing.bmv = sold.data.find((v) => v.listing_id === d.listing.id)?.discount;
  const me = [profile.full_name, profile.ren_number, profile.phone].filter(Boolean).join("\n");
  const deals = rows.flatMap((d) => { const c = criteriaSchema.safeParse(d.criteria); return c.success ? [{ d, c: c.data as Criteria }] : []; });
  return (
    <>
      <PageHeader title="Deal Matcher" description="Listings for sale or rent that suit your buyers and the WTB posts you imported. A listing that breaks a mandatory requirement is never shown." />
      <DealRefresher />
      <nav aria-label="Deal lists" className="mb-5 flex gap-2 overflow-x-auto pb-1">{TABS.map(([k, label]) => (
        <Link key={k} href={k === "all" ? "/deals" : `/deals?tab=${k}`} aria-current={tab === k ? "page" : undefined} className={cn("rounded-full border bg-card px-3.5 py-2 text-sm font-medium whitespace-nowrap hover:bg-accent", tab === k && "border-brand bg-brand-soft text-brand")}>{label} <span className="tabular-nums opacity-70">{counts[k].toLocaleString()}</span></Link>
      ))}</nav>
      {deals.length ? <ul className="space-y-5">{deals.map(({ d, c }) => <DealCard key={d.id} d={d} criteria={c} me={me} waListing={profile.wa_listing ?? WA_DEFAULTS.wa_listing} waBuyer={profile.wa_buyer ?? WA_DEFAULTS.wa_buyer} />)}</ul>
        : <EmptyState icon={Handshake} title={tab === "all" ? "No matches yet" : "Nothing in this list"} description={tab === "all" ? "Matches appear when you have listings, and WTB posts or saved buyers to compare them with." : "Matches move here as you work through them."}>{tab === "all" && <Button asChild><Link href="/master/telegram#export">Import from Telegram</Link></Button>}</EmptyState>}
      <Pagination page={page} count={counts[tab]} size={SIZE} params={params} base="/deals" />
    </>
  );
}
