import Link from "next/link";
import { Bookmark } from "lucide-react";
import { EmptyState, Panel, PanelLink, StatusBadge } from "@/components/shared/display";
import { hrefOf, placeOf } from "@/components/master/listing-card";
import { priceLabel } from "@/lib/share";
import { requireUser } from "@/lib/supabase/server";
import { AlertSwitch } from "./alert-switch";

/** Listings kept for a buyer, and whether new listings are checked for them. */
export async function MatchPanel({ leadId }: { leadId: string }) {
  const { supabase } = await requireUser();
  const [short, search] = await Promise.all([
    supabase.from("buyer_shortlist").select("master_listings(id, code, property_id, title, area, city, state, transaction_type, asking_price, rental_price, availability)").eq("lead_id", leadId).order("created_at", { ascending: false }).limit(100),
    supabase.from("buyer_searches").select("alerts").eq("lead_id", leadId).maybeSingle(),
  ]);
  if (short.error ?? search.error) throw new Error((short.error ?? search.error)!.message);
  const rows = short.data!.flatMap((x) => (x.master_listings ? [x.master_listings] : []));
  return (
    <Panel title="Shortlist" action={<PanelLink href={`/matching?lead=${leadId}`}>Open matches</PanelLink>} bodyClass="px-5 py-1">
      {rows.length ? <ul className="divide-y">{rows.map((r) => (
        <li key={r.id}><Link href={hrefOf(r)} className="group flex items-center gap-3 py-3"><span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium group-hover:underline">{r.title}</span><span className="block truncate text-xs text-muted-foreground">{placeOf(r)} · {priceLabel(r)}</span></span><StatusBadge value={r.availability} /></Link></li>
      ))}</ul> : <EmptyState compact icon={Bookmark} title="Nothing shortlisted yet" description="Open the matches and shortlist the properties worth sending." />}
      {search.data && <AlertSwitch leadId={leadId} on={search.data.alerts} />}
    </Panel>
  );
}
