import type { Metadata } from "next";
import Link from "next/link";
import { Building2, CheckSquare, History, List, Plus, UserPlus, Users } from "lucide-react";
import { MasterSearchBar, SearchShortcuts } from "@/components/master/search-bar";
import { Timeline, type TimelineEntry } from "@/components/leads/timeline";
import { Thumb } from "@/components/properties/property-list";
import { EmptyState, PageHeader, Panel, PanelLink, StatusBadge } from "@/components/shared/display";
import { TaskDialog } from "@/components/tasks/task-dialog";
import { TaskItem } from "@/components/tasks/task-item";
import { Button } from "@/components/ui/button";
import { callName, formatDate, isoDay } from "@/lib/format";
import { getSearches } from "@/lib/master";
import { asTasks, signThumbs } from "@/lib/queries";
import { priceLabel } from "@/lib/share";
import { getProfile, requireUser } from "@/lib/supabase/server";
import type { Property } from "@/lib/types";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Dashboard" };

type Stats = { properties: Record<string, number>; leads: Record<string, number>; tasks: { overdue: number; today: number } };

function StatGroup({ title, href, items }: { title: string; href: string; items: { label: string; value: number; href: string; alert?: boolean }[] }) {
  return (
    <Panel title={title} action={<PanelLink href={href}>View all</PanelLink>} bodyClass="p-0">
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-b-xl bg-border sm:grid-cols-3">
        {items.map((s) => (
          <Link key={s.label} href={s.href} className="bg-card px-5 py-4 hover:bg-accent">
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
  const [profile, searches, stats, tasks, activity, properties, leads] = await Promise.all([
    getProfile(),
    getSearches(),
    supabase.rpc("dashboard_stats"),
    supabase.from("follow_up_tasks_view").select("*").eq("status", "Pending").order("due_at").limit(6),
    supabase.from("lead_activities").select("*, leads(full_name)").in("activity_type", ["Call", "WhatsApp", "SMS", "Email", "Meeting", "Viewing", "Follow-Up Scheduled", "Follow-Up Completed"]).order("occurred_at", { ascending: false }).limit(6),
    supabase.from("properties_view").select("*").order("created_at", { ascending: false }).limit(5),
    supabase.from("leads").select("id, code, full_name, category, status, classification, created_at").order("created_at", { ascending: false }).limit(5),
  ]);
  const error = [stats, tasks, activity, properties, leads].find((r) => r.error)?.error;
  if (error) throw new Error(error.message);
  const { properties: p, leads: l, tasks: t } = stats.data as unknown as Stats;
  const recent = await signThumbs((properties.data ?? []) as unknown as Property[]);
  const due = [t.today && `${t.today} due today`, t.overdue && `${t.overdue} overdue`].filter(Boolean).join(", ");
  const first = callName(profile.full_name);
  return (
    <>
      <PageHeader title={first ? `Welcome back, ${first}` : "Dashboard"} description={`${formatDate(isoDay())}. ${due ? `Follow-ups: ${due}.` : "No follow-ups due today."}`}>
        <Button asChild><Link href="/properties/new"><Plus />Add property</Link></Button>
        <Button variant="outline" className="bg-card" asChild><Link href="/leads/new"><UserPlus />Add lead</Link></Button>
        <TaskDialog trigger={<Button variant="outline" className="bg-card"><CheckSquare />Add follow-up</Button>} />
        <Button variant="outline" className="bg-card" asChild><Link href="/properties"><List />View all listings</Link></Button>
      </PageHeader>
      <div className="mb-6">
        <MasterSearchBar />
        <SearchShortcuts {...searches} />
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        <StatGroup title="My listings" href="/properties" items={[
          { label: "Active listings", value: p.active, href: "/properties?listing=Active" },
          { label: "Available", value: p.available, href: "/properties?status=Available" },
          { label: "Reserved", value: p.reserved, href: "/properties?status=Reserved" },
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
