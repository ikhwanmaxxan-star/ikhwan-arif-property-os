import type { Metadata } from "next";
import Link from "next/link";
import { shortName } from "@/lib/short-name";
import { Database, Radar, Users } from "lucide-react";
import { OfficialSales } from "@/components/radar/official-sales";
import { RadarRefresher } from "@/components/radar/refresher";
import { GradeA } from "@/components/grades/grade-a";
import { TelegramRadar } from "@/components/radar/telegram-radar";
import { EmptyState, PageHeader, StatusBadge } from "@/components/shared/display";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { buyersFor, openBuyers } from "@/lib/buyers-for";
import { flip, readCosts, type FlipCosts } from "@/lib/flip";
import { formatNumber, formatRM } from "@/lib/format";
import { readRules } from "@/lib/grading";
import { MARKET_GROUPS, RADAR_STATES } from "@/lib/market";
import { param, type Params } from "@/lib/queries";
import { gapText, missing, type RadarPage, type RadarRow, type Valuation } from "@/lib/radar";
import { getProfile, requireUser } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "BMV Radar" };
export const maxDuration = 300; // copying a state's sales from NAPIC
const between = (s: string | undefined, low: number, high: number, or: number) => { const n = Number((s ?? "").replace(/[^\d.]/g, "")); return s?.trim() && Number.isFinite(n) ? Math.min(high, Math.max(low, n)) : or; };

function Estimate({ label, v }: { label: string; v: Valuation | null }) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-muted-foreground">{label}</p>
      {v?.value != null ? <><p className="mt-0.5 font-semibold tabular-nums">{formatRM(v.value)}</p><p className={cn("text-sm", (v.discount ?? 0) > 0 ? "font-medium text-ok" : "text-muted-foreground")}>{v.discount ? `Listing is ${gapText(v.discount)}` : "Listing is at this price"}</p></>
        : <p className="mt-0.5 text-sm text-muted-foreground">{missing(v)}</p>}
    </div>
  );
}

function Card({ l, costs, buyers }: { l: RadarRow; costs: FlipCosts; buyers: string[] }) {
  const profit = l.sale?.value ? Math.round(flip(l.asking_price, l.sale.value, costs).profit) : null, main = l.sale?.value ? l.sale : l.ask;
  return (
    <li className="rounded-xl border bg-card p-5 shadow-soft" data-radar={l.code}>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h2 className="font-semibold break-words"><Link href={`/radar/${l.id}`} className="hover:underline">{l.title}</Link></h2>
          <p className="mt-0.5 text-sm text-muted-foreground">{[...new Set([l.project_name, l.area ?? l.city, l.state].filter(Boolean))].join(", ")}</p>
        </div>
        <div className="flex flex-wrap gap-2">{l.offer && <StatusBadge value={l.offer} />}{main?.confidence && <StatusBadge value={`${main.confidence} confidence`} />}</div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div><p className="text-xs text-muted-foreground">Asking price</p><p className="mt-0.5 text-lg font-bold tabular-nums">{formatRM(l.asking_price)}</p><p className="text-sm text-muted-foreground">{[l.category, l.built_up_sqft ? formatNumber(l.built_up_sqft, "sqft") : l.land_sqft ? `land ${formatNumber(l.land_sqft, "sqft")}` : null].filter(Boolean).join(", ") || "Type unknown"}</p></div>
        <Estimate label="NAPIC completed sales" v={l.sale} /><Estimate label="Portal asking prices" v={l.ask} />
        <div><p className="text-xs text-muted-foreground">Estimated flipping profit</p><p className={cn("mt-0.5 font-semibold tabular-nums", profit !== null && profit < 0 && "text-bad")}>{profit === null ? "–" : `${profit < 0 ? "−" : ""}${formatRM(Math.abs(profit))}`}</p><p className="text-sm text-muted-foreground">{profit === null ? "Needs completed sales" : "After your costs"}</p></div>
      </div>
      {buyers.length > 0 && <p className="mt-4 flex items-start gap-1.5 text-sm"><Users className="mt-0.5 size-4 shrink-0 text-brand" /><span className="min-w-0 break-words">Fits {buyers.slice(0, 3).join(", ")}{buyers.length > 3 && ` and ${buyers.length - 3} more`}</span></p>}
      <Link href={`/radar/${l.id}`} className="mt-4 inline-block text-sm font-medium text-brand hover:underline">See the comparables and costs</Link>
    </li>
  );
}

export default async function RadarPageView({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams, tab = ["asking", "deeper", "none"].find((t) => t === param(params, "tab")) ?? "shortlist";
  // Someone who asks for more than the usual upper limit wants everything from there up
  const min = between(param(params, "min"), 0, 90, 20), upper = between(param(params, "most"), 1, 100, 30), most = upper > min ? upper : 100, max = between(param(params, "max"), 10_000, 1e9, 1_450_000);
  const state = RADAR_STATES.find((s) => s === param(params, "state")), group = MARKET_GROUPS.find((g) => g === param(params, "type")) ?? "";
  const { supabase } = await requireUser();
  const [profile, official, result] = await Promise.all([getProfile(), supabase.from("market_official").select("records, checked_at").maybeSingle(), supabase.rpc("radar_page", { p_tab: tab, p_discount: min, p_price: max, p_states: state ? [state] : [], p_group: group, p_most: most })]);
  if (result.error) throw new Error(result.error.message);
  if (official.error) throw new Error(official.error.message);
  const live = profile.is_owner && !profile.demo_mode, { records, counts, rows } = result.data as unknown as RadarPage;
  // No row: the first copy stopped part way. Fewer sales than were copied: some went missing.
  const due = live && (!official.data || records.transactions < official.data.records || new Date(official.data.checked_at) < new Date(new Date().getTime() - 864e5));
  const costs = readCosts(profile.flip_costs, profile), empty = !records.transactions && !records.asking;
  const [buyers, full] = rows.length ? await Promise.all([openBuyers(), supabase.from("master_listings").select("*").in("id", rows.map((r) => r.id))]) : [[], { data: [], error: null }];
  if (full.error) throw new Error(full.error.message);
  const fits = new Map(full.data.map((l) => [l.id, buyersFor({ ...l, bmv: rows.find((r) => r.id === l.id)!.sale?.discount }, buyers).map((b) => b.name)]));
  // Each home under the name of its condo or housing area
  const posts = new Map(full.data.map((l) => [l.id, l.description]));
  for (const r of rows) if (!r.property_id) r.title = shortName(r, posts.get(r.id));
  const href = (t: string) => { const q = new URLSearchParams(Object.entries(params).flatMap(([k, v]) => (typeof v === "string" && k !== "tab" ? [[k, v]] : []))); if (t !== "shortlist") q.set("tab", t); return `/radar${q.size ? `?${q}` : ""}`; };
  return (
    <>
      <PageHeader title="BMV Radar" description="Finds homes priced below what similar ones sold for. An estimate, not a valuer's report.">
        <Button asChild variant="outline" className="bg-card"><Link href="/radar/data"><Database />Market data</Link></Button>
      </PageHeader>
      {empty ? <EmptyState icon={Radar} title={live ? "Getting the radar ready" : "Add market data to start"} description={live ? "The radar compares your listings with completed sales. The app is getting them from NAPIC now, for all three states. This happens once and takes a few minutes. The radar opens when it is done." : "The radar needs completed sales to compare your listings with. The owner can get them from NAPIC."}>{live ? <OfficialSales first label="Get sales from NAPIC" /> : <Button asChild><Link href="/radar/data">Add market data</Link></Button>}</EmptyState> : <>
        {due && <OfficialSales auto label="" />}
        <RadarRefresher />
        {!profile.demo_mode && records.transactions > 0 && <TelegramRadar key={max} scope={profile.is_owner ? "" : profile.id} band={{ min: 15, most: 70, max }} />}
        {!profile.demo_mode && <GradeA rules={readRules(profile.grade_rules)} state={state} group={group || undefined} max={param(params, "max") ? max : undefined} min={param(params, "min") ? min : undefined} />}
        <h2 className="font-semibold">Saved listings</h2>
        <p className="mt-0.5 mb-3 text-sm text-muted-foreground">Priced {most < 100 ? `${min}% to ${most}%` : `at least ${min}%`} below completed sales, up to {formatRM(max)}.</p>
        <form action="/radar" className="mb-5 grid grid-cols-2 items-end gap-3 rounded-xl border bg-card p-4 lg:grid-cols-[1fr_1fr_1fr_1.2fr_1.4fr_auto] [&_label]:text-[13px] [&_label]:font-medium [&_label>div]:mt-1.5 [&_label>div]:w-full">
          {tab !== "shortlist" && <input type="hidden" name="tab" value={tab} />}
          <label>At least % below<Input name="min" inputMode="decimal" defaultValue={min} className="mt-1.5 font-normal" /></label>
          <label>At most % below<Input name="most" inputMode="decimal" defaultValue={most} className="mt-1.5 font-normal" /></label>
          <label>Highest price (RM)<Input name="max" inputMode="numeric" defaultValue={max.toLocaleString("en-MY")} className="mt-1.5 font-normal" /></label>
          <label>State<NativeSelect name="state" defaultValue={state ?? ""} className="font-normal"><option value="">All three states</option>{RADAR_STATES.map((s) => <option key={s}>{s}</option>)}</NativeSelect></label>
          <label>Property type<NativeSelect name="type" defaultValue={group} className="font-normal"><option value="">All types</option>{MARKET_GROUPS.map((g) => <option key={g}>{g}</option>)}</NativeSelect></label>
          <Button type="submit" className="col-span-2 lg:col-span-1">Show</Button>
        </form>
        <nav aria-label="Radar lists" className="mb-5 flex gap-2 overflow-x-auto pb-1">{([["shortlist", "Shortlist", counts.shortlist], ["asking", "Below portal asking only", counts.asking], ["deeper", "Check first", counts.deeper], ["none", "Cannot compare yet", counts.none]] as const).map(([k, label, n]) => (
          <Link key={k} href={href(k)} aria-current={tab === k ? "page" : undefined} className={cn("rounded-full border bg-card px-3.5 py-2 text-sm font-medium whitespace-nowrap hover:bg-accent", tab === k && "border-brand bg-brand-soft text-brand")}>{label} <span className="tabular-nums opacity-70">{n.toLocaleString()}</span></Link>
        ))}</nav>
        <p className="mb-4 text-sm text-muted-foreground">{tab === "asking" ? "These have no completed sales to compare with. Sellers often ask for more than they get, so treat them as leads to check." : tab === "deeper" ? "Check these with the agent first. Either the price is so low that there is usually a reason, such as an auction or a mistake in the ad, or the sales nearby are too different to be sure." : tab === "none" ? `${counts.no_type.toLocaleString()} need an exact property type and ${counts.no_size.toLocaleString()} need a size. The rest need more market data for their project or area.` : `${counts.valued.toLocaleString()} of ${counts.checked.toLocaleString()} listings could be compared with ${records.transactions.toLocaleString()} completed sales.`}</p>
        {rows.length ? <ul className="space-y-4">{rows.map((l) => <Card key={l.id} l={l} costs={costs} buyers={fits.get(l.id) ?? []} />)}</ul> : <EmptyState icon={Radar} title="Nothing here" description={tab === "shortlist" ? "No listing is far enough below completed sales. Try a wider percentage, or add market data for more projects." : "No listings in this list."} />}
        {rows.length === 100 && <p className="mt-4 text-sm text-muted-foreground">Showing the first 100. Narrow the filters to see others.</p>}
      </>}
    </>
  );
}
