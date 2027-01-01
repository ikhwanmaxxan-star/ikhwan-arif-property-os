import type { Metadata } from "next";
import Link from "next/link";
import { withNames } from "@/lib/short-name";
import { headers } from "next/headers";
import { Suspense } from "react";
import { Building2, CheckSquare, History, List, Plus, Sparkles, Upload, UserPlus, Users } from "lucide-react";
import { DemoButton } from "@/components/layout/top-bar";
import { ListingCard, ListingRow, type CardRow } from "@/components/master/listing-card";
import { ShareLink } from "@/components/layout/share-link";
import { DealRefresher } from "@/components/deals/refresher";
import { DashboardHero } from "@/components/matching/hero";
import { Timeline, type TimelineEntry } from "@/components/leads/timeline";
import { Thumb } from "@/components/properties/property-list";
import { EmptyState, Panel, PanelLink, StatusBadge } from "@/components/shared/display";
import { TaskDialog } from "@/components/tasks/task-dialog";
import { TaskItem } from "@/components/tasks/task-item";
import { Button } from "@/components/ui/button";
import { callName, formatDate } from "@/lib/format";
import { getBuyerAlerts } from "@/lib/matching";
import { asTasks, signThumbs } from "@/lib/queries";
import { priceLabel } from "@/lib/share";
import { getProfile, requireUser } from "@/lib/supabase/server";
import type { Property } from "@/lib/types";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Dashboard" };

const greeting = () => { const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Asia/Kuala_Lumpur" }).format(new Date())); return h < 12 ? "Selamat pagi" : h < 14 ? "Selamat tengah hari" : h < 19 ? "Selamat petang" : "Selamat malam"; };

const tile = "group rounded-xl border bg-card p-5 shadow-soft transition duration-200 hover:-translate-y-0.5 hover:border-brand/40";
const STATUS = [["Available", "Available", "bg-linear-135 from-[#0c8750] to-[#07633a] text-white"], ["Reserved", "Booked", "bg-linear-135 from-[#ffc145] to-[#f59e0b] text-[#3a2300]"], ["Sold", "Sold", "bg-linear-135 from-[#d93847] to-[#ac1d31] text-white"]] as const;
const Tile = ({ href, label, value, note }: { href: string; label: string; value: number; note: string }) => (
  <Link href={href} className={tile}><span className="block text-sm text-muted-foreground">{label}</span><span className="mt-1.5 block text-3xl font-bold tracking-tight tabular-nums">{value.toLocaleString()}</span><span className="mt-1 block text-[13px] text-brand">{note}</span></Link>
);
async function BuyerMatches() {
  const list = await getBuyerAlerts();
  if (!list.length) return null;
  return (
    <section className="mb-8"><SectionTitle title="Best matches for my buyers" href="/alerts" />
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{list.slice(0, 6).map((b) => (
        <li key={b.lead_id}><Link href={`/matching?lead=${b.lead_id}`} className={cn(tile, "flex items-center gap-4 p-4")}><span className="rounded-full bg-brand-soft p-3 text-brand"><Sparkles className="size-5" /></span>
          <span className="min-w-0"><span className="block truncate font-semibold">{b.name}</span><span className="block text-sm text-muted-foreground">{b.count} new {b.count === 1 ? "match" : "matches"}</span><span className="block truncate text-[13px] text-muted-foreground">{b.top}</span></span></Link></li>
      ))}</ul></section>
  );
}
const SectionTitle = ({ title, href }: { title: string; href: string }) => <div className="mb-3 flex items-baseline justify-between gap-3"><h2 className="text-lg font-bold tracking-tight">{title}</h2><PanelLink href={href}>View all</PanelLink></div>;

type Stats = { properties: Record<string, number>; leads: Record<string, number>; tasks: { overdue: number; today: number } };

function StatGroup({ title, href, items }: { title: string; href: string; items: { label: string; value: number; href: string; alert?: boolean }[] }) {
  return (
    <Panel title={title} action={<PanelLink href={href}>View all</PanelLink>} bodyClass="p-0">
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-b-xl bg-border sm:grid-cols-3">
        {items.map((s) => (
          <Link key={s.label} href={s.href} className="bg-popover/85 px-5 py-4 hover:bg-accent">
            <span className="block text-[13px] text-muted-foreground">{s.label}</span>
            <span className={cn("mt-1 block text-2xl font-semibold", s.alert && s.value > 0 && "text-destructive")}>{s.value.toLocaleString()}</span>
          </Link>
        ))}
      </div>
    </Panel>
  );
}

export default async function DashboardPage() {
  const { supabase } = await requireUser();
  const only = (v: string) => supabase.rpc("search_master", { p: { limit: 1, offset: 0, availability: [v] } });
  const [h, board, available, booked, sold, bmv, deals, profile, master, latest, reduced, stats, tasks, activity, properties, leads] = await Promise.all([
    headers(),
    supabase.from("board_links").select("token, active").maybeSingle(),
    only("Available"), only("Reserved"), only("Sold"),
    supabase.rpc("bmv_count"),
    supabase.rpc("source_stats"),
    getProfile(),
    supabase.rpc("master_stats"),
    supabase.rpc("search_master", { p: { limit: 6, offset: 0 } }),
    supabase.rpc("search_master", { p: { limit: 6, offset: 0, dropped: true, availability: ["Available", "Unverified", "Recheck Required"] } }),
    supabase.rpc("dashboard_stats"),
    supabase.from("follow_up_tasks_view").select("*").eq("status", "Pending").order("due_at").limit(6),
    supabase.from("lead_activities").select("*, leads(full_name)").in("activity_type", ["Call", "WhatsApp", "SMS", "Email", "Meeting", "Viewing", "Follow-Up Scheduled", "Follow-Up Completed"]).order("occurred_at", { ascending: false }).limit(6),
    supabase.from("properties_view").select("*").order("created_at", { ascending: false }).limit(5),
    supabase.from("leads").select("id, code, full_name, category, status, classification, created_at").order("created_at", { ascending: false }).limit(5),
  ]);
  const error = [board, available, booked, sold, bmv, deals, master, latest, reduced, stats, tasks, activity, properties, leads].find((r) => r.error)?.error;
  if (error) throw new Error(error.message);
  const { properties: p, leads: l, tasks: t } = stats.data as unknown as Stats;
  const recent = await signThumbs((properties.data ?? []) as unknown as Property[]);
  const d = deals.data as unknown as { wanted: number; sources: number; new: number; excellent: number };
  const m = master.data as unknown as Record<string, number>, hits = (d: unknown) => (d as { rows: (Omit<CardRow, "thumb"> & { main_image_path: string | null })[] }).rows;
  const [fresh, drops] = await Promise.all([latest, reduced].map(async (x) => signThumbs(await withNames(supabase, hits(x.data)))));
  const due = [t.today && `${t.today} due today`, t.overdue && `${t.overdue} overdue`].filter(Boolean).join(", ");
  const first = callName(profile.full_name);
  return (
    <>
      <header className="-mx-4 -mt-6 rounded-b-[1.75rem] page-band px-5 pt-5 pb-18 text-white sm:-mx-6 sm:px-7 lg:mx-0 lg:mt-0 lg:rounded-3xl lg:px-8 lg:pt-8 lg:pb-20">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{greeting()}{first && `, ${first}`}</h1>
        <p className="mt-1 text-white/90">What is your buyer looking for? {due && <Link href="/tasks" className="font-medium text-gold hover:underline">Follow-ups: {due}.</Link>}</p>
      </header>
      <div className="-mt-13 lg:mx-8"><DashboardHero /></div>
      <DealRefresher />
      <div className="mb-3 grid grid-cols-3 gap-2.5 sm:gap-4">
        {STATUS.map(([k, label, tone], i) => <Link key={k} href={`/master?availability=${k}`} className={cn("rounded-2xl p-3.5 font-semibold transition hover:brightness-97 sm:p-5", tone)}><span className="block text-[1.7rem] leading-tight font-extrabold tabular-nums sm:text-4xl">{((([available, booked, sold][i].data as { total: number } | null)?.total) ?? 0).toLocaleString()}</span><span className="text-sm sm:text-base">{label}</span></Link>)}
      </div>
      {board.data?.active ? <ShareLink url={`${h.get("x-forwarded-proto") ?? "http"}://${h.get("x-forwarded-host") ?? h.get("host")}/listings/${board.data.token}`} /> : <div className="mb-8" />}
      {drops.length > 0 && (
        <section className="mb-8"><SectionTitle title="Reduced prices" href="/master?tab=drops" />
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{drops.map((x) => <li key={x.id}><ListingRow r={x} /></li>)}</ul></section>
      )}
      <Suspense><BuyerMatches /></Suspense>
      {fresh.length ? (
        <section className="mb-8"><SectionTitle title="Latest listings" href="/master?view=cards" />
          <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{fresh.map((x) => <li key={x.id}><ListingCard r={x} badge={<StatusBadge value={x.availability} className="shadow-sm" />} /></li>)}</ul></section>
      ) : (
        <div className="mb-8"><EmptyState icon={Building2} title="Your database is ready for its first listings" description="Import a Telegram export or a file, paste a copied message, or look around with fictional examples first.">
          <Button asChild><Link href="/master/telegram#export"><Upload />Import from Telegram</Link></Button><Button asChild variant="outline"><Link href="/master/import">Import a file</Link></Button>{!profile.demo_mode && <DemoButton on label="Try Demo Mode" />}
        </EmptyState></div>
      )}
      <h2 className="mb-3 text-lg font-bold tracking-tight">At a glance</h2>
      <div className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        <Tile href="/master" label="Total WTS Listings" value={m.total} note="For sale and for rent" />
        <Tile href="/wanted" label="Total WTB Requirements" value={d.wanted} note="From other agents" />
        <Tile href="/deals" label="New Matching Opportunities" value={d.new} note="Found today" />
        <Tile href="/deals?tab=excellent" label="Excellent Matches" value={d.excellent} note="Every must is met" />
        <Tile href="/master?days=1" label="New Listings Today" value={m.today} note="See what came in" />
        <Tile href="/master?tab=drops" label="Price Reductions" value={m.dropped} note="Now cheaper" />
        <Tile href="/master?tab=due" label="Listings Needing Verification" value={m.due} note="Ask the agents" />
        <Tile href="/radar" label="Potential BMV Opportunities" value={bmv.data ?? 0} note="20% to 30% below sold prices" />
        <Tile href="/master/telegram" label="Total Telegram Sources" value={d.sources} note="Import more" />
      </div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-bold tracking-tight">My work</h2><div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" className="bg-card" asChild><Link href="/properties/new"><Plus />Add property</Link></Button>
        <Button size="sm" variant="outline" className="bg-card" asChild><Link href="/leads/new"><UserPlus />Add lead</Link></Button>
        <TaskDialog trigger={<Button size="sm" variant="outline" className="bg-card"><CheckSquare />Add follow-up</Button>} />
        <Button size="sm" variant="outline" className="bg-card" asChild><Link href="/properties"><List />View all listings</Link></Button>
      </div></div>
      <div className="grid gap-5 xl:grid-cols-2">
        <StatGroup title="My listings" href="/properties" items={[
          { label: "Active listings", value: p.active, href: "/properties?listing=Active" },
          { label: "Available", value: p.available, href: "/properties?status=Available" },
          { label: "Booked", value: p.reserved, href: "/properties?status=Reserved" },
          { label: "Sold", value: p.sold, href: "/properties?status=Sold" },
          { label: "Rented", value: p.rented, href: "/properties?status=Rented" },
          { label: "Expired", value: p.expired, href: "/properties?status=Expired", alert: true },
        ]} />
        <StatGroup title="CRM overview" href="/leads" items={[
          { label: "Total leads", value: l.total, href: "/leads" },
          { label: "New leads", value: l.new, href: "/leads?status=New" },
          { label: "Active buyers", value: l.active_buyers, href: "/leads?category=Buyer&stage=open" },
          { label: "Active owners", value: l.active_owners, href: "/leads?category=Owner&stage=open" },
          { label: "Hot leads", value: l.hot, href: "/leads?classification=Hot&stage=open" },
          { label: "Need follow-up", value: l.needs_follow_up, href: "/leads?stage=follow-up", alert: true },
        ]} />
        <Panel title="Upcoming follow-ups" action={<PanelLink href="/tasks">View all</PanelLink>} bodyClass="px-5 py-1">
          {tasks.data?.length ? <ul className="divide-y">{asTasks(tasks.data).map((x) => <TaskItem key={x.id} task={x} compact />)}</ul> : <EmptyState compact icon={CheckSquare} title="Nothing scheduled" description="Add a follow-up so no lead goes cold." />}
        </Panel>
        <Panel title="Latest follow-up activity">
          {activity.data?.length ? <Timeline items={activity.data as TimelineEntry[]} showLead readOnly /> : <EmptyState compact icon={History} title="No activity yet" description="Calls, messages and viewings you record appear here." />}
        </Panel>
        <Panel title="Recently added properties" action={<PanelLink href="/properties">View all</PanelLink>} bodyClass="px-5 py-1">
          {recent.length ? <ul className="divide-y">{recent.map((x) => (
            <li key={x.id}><Link href={`/properties/${x.id}`} className="group flex items-center gap-3 py-3">
              <Thumb src={x.thumb} className="h-11 w-14 shrink-0 rounded-md" />
              <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium group-hover:underline">{x.title}</span><span className="block truncate text-xs text-muted-foreground">{x.area} · {priceLabel(x)}</span></span>
              <StatusBadge value={x.effective_status} />
            </Link></li>))}</ul> : <EmptyState compact icon={Building2} title="No listings yet" />}
        </Panel>
        <Panel title="Recently added leads" action={<PanelLink href="/leads">View all</PanelLink>} bodyClass="px-5 py-1">
          {leads.data?.length ? <ul className="divide-y">{leads.data.map((x) => (
            <li key={x.id}><Link href={`/leads/${x.id}`} className="group flex min-h-17 items-center gap-3 py-3">
              <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium group-hover:underline">{x.full_name}</span><span className="block text-xs text-muted-foreground">{x.category} · {formatDate(x.created_at)}</span></span>
              <StatusBadge value={x.classification} /><StatusBadge value={x.status} />
            </Link></li>))}</ul> : <EmptyState compact icon={Users} title="No leads yet" />}
        </Panel>
      </div>
    </>
  );
}
