import type { Metadata } from "next";
import Link from "next/link";
import { Bell, CheckSquare, Clock, Flame, Sparkles, TrendingDown, TrendingUp } from "lucide-react";
import { dropOf } from "@/components/master/listing-card";
import { EmptyState, PageHeader, Panel } from "@/components/shared/display";
import { ReadDealAlerts } from "@/components/grades/read-alerts";
import { dealAlerts } from "@/lib/deals";
import { formatRM } from "@/lib/format";
import { pct } from "@/lib/grading";
import { getBuyerAlerts } from "@/lib/matching";
import { requireUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Alerts" };

export default async function AlertsPage() {
  const { supabase } = await requireUser();
  const [buyers, favourites, stats, tasks, deals] = await Promise.all([
    getBuyerAlerts(), supabase.from("master_listings").select("id, code, property_id, title, transaction_type, asking_price, rental_price, previous_price").eq("is_favourite", true).eq("archived", false).not("previous_price", "is", null).order("updated_at", { ascending: false }).limit(100),
    supabase.rpc("master_stats"), supabase.rpc("task_counts"), dealAlerts(),
  ]);
  const error = favourites.error ?? stats.error ?? tasks.error;
  if (error) throw new Error(error.message);
  const drops = favourites.data!.filter((r) => dropOf(r) > 0), t = tasks.data as { today: number; overdue: number }, due = (stats.data as unknown as { due: number }).due;
  const news = { grade_a: [Sparkles, "New Grade A"], upgraded: [TrendingUp, "Upgraded to Grade A"], drop: [TrendingDown, "Price reduced"], cheapest: [Flame, "Cheapest in its development"] } as const;
  const items = [
    ...deals.map((d) => ({ key: d.id, icon: news[d.kinds[0]][0], href: `/telegram?deal=${d.id}`, title: `${d.kinds.map((k, i) => (i ? news[k][1].replace(/^./, (c) => c.toLowerCase()) : news[k][1])).join(", ")}: ${d.title}`, note: [formatRM(d.price), d.was && `was ${formatRM(d.was)}`, d.discount !== null && d.discount > 0 && `${pct(d.discount)} below transaction value`].filter(Boolean).join(", ") })),
    ...buyers.map((b) => ({ key: b.lead_id, icon: Sparkles, href: `/matching?lead=${b.lead_id}`, title: `${b.count} new ${b.count === 1 ? "property meets" : "properties meet"} ${b.name}'s requirements`, note: b.count > 1 ? `Including ${b.top}` : b.top })),
    ...drops.map((r) => ({ key: r.id, icon: TrendingDown, href: r.property_id ? `/properties/${r.property_id}` : `/master/${r.id}`, title: `${r.title} is ${formatRM(dropOf(r))} lower`, note: "One of your favourites" })),
    ...(t.overdue ? [{ key: "overdue", icon: CheckSquare, href: "/tasks?view=overdue", title: `${t.overdue} overdue ${t.overdue === 1 ? "follow-up" : "follow-ups"}`, note: "Contact them today" }] : []),
    ...(t.today ? [{ key: "today", icon: CheckSquare, href: "/tasks", title: `${t.today} ${t.today === 1 ? "follow-up" : "follow-ups"} due today`, note: "" }] : []),
    ...(due ? [{ key: "due", icon: Clock, href: "/master?tab=due", title: `${due.toLocaleString()} ${due === 1 ? "listing needs" : "listings need"} an availability check`, note: "Ask the agent before you offer them" }] : []),
  ];
  return (
    <>
      <PageHeader title="Alerts" description="Checked each time you open HartaOS.">{deals.length > 0 && <ReadDealAlerts />}</PageHeader>
      {items.length ? (
        <Panel bodyClass="p-0"><ul className="divide-y">{items.map(({ key, icon: Icon, href, title, note }) => (
          <li key={key}><Link href={href} className="flex items-center gap-4 px-5 py-4 transition-colors hover:bg-accent"><span className="rounded-full bg-brand-soft p-2.5 text-brand"><Icon className="size-4.5" /></span><span className="min-w-0"><span className="block font-medium">{title}</span>{note && <span className="block truncate text-sm text-muted-foreground">{note}</span>}</span></Link></li>
        ))}</ul></Panel>
      ) : <EmptyState icon={Bell} title="Nothing needs your attention" description="Save a buyer in Buyer Matching and new listings are checked for them. Favourite a listing to hear about a lower price." />}
    </>
  );
}
