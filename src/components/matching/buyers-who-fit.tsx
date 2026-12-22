import Link from "next/link";
import { Users } from "lucide-react";
import { EmptyState, Panel, StatusBadge } from "@/components/shared/display";
import type { Scored } from "@/lib/buyer";
import { buyersFor, openBuyers } from "@/lib/buyers-for";
import { requireUser } from "@/lib/supabase/server";
import { ShortlistToggle } from "./shortlist-toggle";

const SHOWN = 10;
/** Own buyers and tenants whose mandatory requirements this listing does not break. */
export async function BuyersWhoFit({ listing }: { listing: Scored }) {
  const { supabase } = await requireUser();
  const [buyers, short] = await Promise.all([openBuyers(), supabase.from("buyer_shortlist").select("lead_id").eq("listing_id", listing.id)]);
  if (short.error) throw new Error(short.error.message);
  const fits = buyersFor(listing, buyers), kept = new Set(short.data.map((x) => x.lead_id));
  return (
    <Panel title={`Your buyers who fit${fits.length ? ` (${fits.length})` : ""}`} bodyClass="px-5 py-1">
      {fits.length ? <ul className="divide-y">{fits.slice(0, SHOWN).map((b) => {
        const ask = b.match.lines.filter((x) => x.state === "unknown").map((x) => x.text);
        return (
          <li key={b.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
            <div className="min-w-0 flex-1 basis-48">
              <p className="flex flex-wrap items-center gap-2 text-sm"><Link href={`/leads/${b.id}`} className="font-medium break-words hover:underline">{b.name}</Link><StatusBadge value={b.classification} /><span className="text-muted-foreground tabular-nums">{b.match.score}% match</span></p>
              {ask.length > 0 && <p className="mt-0.5 text-[13px] text-muted-foreground">To check: {ask.join(", ")}</p>}
            </div>
            <ShortlistToggle leadId={b.id} listingId={listing.id} name={b.name} on={kept.has(b.id)} />
          </li>
        );
      })}{fits.length > SHOWN && <li className="py-3 text-[13px] text-muted-foreground">And {fits.length - SHOWN} more.</li>}</ul>
        : <EmptyState compact icon={Users} title="No buyer fits yet" description="Buyers in WTB Leads with an area or a budget are compared here." />}
    </Panel>
  );
}
