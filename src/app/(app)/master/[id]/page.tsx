import type { Metadata } from "next";
import Link from "next/link";
import { shortName } from "@/lib/short-name";
import { notFound, redirect } from "next/navigation";
import { ExternalLink, Megaphone, MessageCircle, Pencil, Phone, Radar } from "lucide-react";
import { ArchiveButton, CopyButton, DeleteListing, ListingNotes, MarkChecked, MasterFavourite, QuickSelect } from "@/components/master/controls";
import { MATCH_COLUMNS, MatchCard, type MatchRow } from "@/components/master/match-card";
import { AskLink, MatchButtons, MatchByCode, SeparateButton, StillAvailable } from "@/components/master/matches";
import { BuyersWhoFit } from "@/components/matching/buyers-who-fit";
import { ListingPhotos } from "@/components/advertising/photos";
import { DetailList, PageHeader, Panel, StatusBadge } from "@/components/shared/display";
import { Button } from "@/components/ui/button";
import { AD_PERMISSIONS, AVAILABILITIES, COA_STATUSES, shown } from "@/lib/constants";
import { formatDate, formatDateTime, formatNumber, formatRM, whatsappUrl } from "@/lib/format";
import { signImages } from "@/lib/queries";
import { agentMessage, listingFacts, priceLabel } from "@/lib/share";
import { getProfile, requireUser } from "@/lib/supabase/server";
import { uuid } from "@/lib/validation";

export const metadata: Metadata = { title: "Listing" };

const ext = (url: string | null, label: string) =>
  url && /^https?:\/\//i.test(url) ? <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-brand hover:underline">{label}<ExternalLink className="size-3" /></a> : null;
const yn = (v: boolean | null) => (v === null ? "Unknown" : v ? "Yes" : "No");

export default async function ListingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!uuid.safeParse(id).success) notFound();
  const { supabase } = await requireUser();
  const [listing, prices, checks, notes, me, pairs, photoRows, sources, sale] = await Promise.all([
    supabase.from("master_listings").select("*").eq("id", id).maybeSingle(),
    supabase.from("master_price_history").select("id, price_type, price, created_at").eq("listing_id", id).order("created_at", { ascending: false }).limit(200),
    supabase.from("master_availability_history").select("id, availability, created_at").eq("listing_id", id).order("created_at", { ascending: false }).limit(200),
    supabase.from("master_notes").select("id, body, created_at").eq("listing_id", id).order("created_at", { ascending: false }).limit(100),
    getProfile(),
    supabase.from("master_pairs").select("listing_id, other_id, status, reasons, score").or(`listing_id.eq.${id},other_id.eq.${id}`).neq("status", "Different").order("score", { ascending: false }).limit(100),
    supabase.from("master_photos").select("id, storage_path").eq("listing_id", id).order("created_at"),
    supabase.from("listing_sources").select("id, source_channel, source_url, posted_on").eq("listing_id", id).order("posted_on", { ascending: false }).limit(100),
    supabase.from("valuations").select("discount").eq("listing_id", id).eq("source", "Transaction").maybeSingle(),
  ]);
  const error = [listing, prices, checks, notes, pairs, photoRows, sources, sale].find((r) => r.error)?.error;
  if (error) throw new Error(error.message);
  const l = listing.data;
  if (!l) notFound();
  if (l.property_id) redirect(`/properties/${l.property_id}`);
  const links = pairs.data!.map((x) => ({ ...x, id: x.listing_id === id ? x.other_id : x.listing_id }));
  const found = links.length ? await supabase.from("master_listings").select(MATCH_COLUMNS).in("id", links.map((x) => x.id)).eq("archived", false) : { data: [], error: null };
  if (found.error) throw new Error(found.error.message);
  const matches = links.flatMap((x) => { const row = (found.data as MatchRow[]).find((r) => r.id === x.id); return row ? [{ ...x, row }] : []; });
  const same = matches.filter((m) => m.status === "Same"), suspected = matches.filter((m) => m.status === "Suspected");
  const photos = await signImages(photoRows.data!.map((x) => ({ ...x, is_main: false })));
  const waiting = l.asked_at && (!l.verified_at || l.asked_at > l.verified_at);
  const wa = (ask: "availability" | "advertising") => whatsappUrl(l.agent_phone, agentMessage(l, me, ask));
  return (
    <>
      <PageHeader title={l.property_id ? l.title : shortName(l, l.description)} description={
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs">{l.code}</span><span>{[l.project_name, l.area, l.state].filter(Boolean).join(", ") || "Location unknown"}</span>
          <StatusBadge value={l.availability} />{l.archived && <StatusBadge value="Archived" />}
        </span>
      }>
        <MasterFavourite id={l.id} propertyId={null} value={l.is_favourite} />
        <CopyButton text={listingFacts(l)} />
        {l.asking_price && l.transaction_type !== "For Rent" && <Button asChild variant="outline" className="bg-card"><Link href={`/radar/${l.id}`}><Radar />Compare price</Link></Button>}
        <Button asChild variant="outline" className="bg-card"><Link href={`/master/${l.id}/advertise`}><Megaphone />Advertise</Link></Button>
        <Button asChild><Link href={`/master/${l.id}/edit`}><Pencil />Edit</Link></Button>
        <ArchiveButton id={l.id} archived={l.archived} />
        <DeleteListing id={l.id} code={l.code} />
      </PageHeader>
      {l.review_note && (
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3 rounded-lg bg-warn-soft px-4 py-3 text-sm text-warn">
          <div className="min-w-0"><p className="font-medium">Please check</p><p className="break-words whitespace-pre-line">{l.review_note}</p></div>
          <MarkChecked id={l.id} />
        </div>
      )}
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="min-w-0 space-y-5 lg:order-2">
          <Panel>
            <p className="text-xl font-semibold">{priceLabel(l) === "–" ? "Price unknown" : priceLabel(l)}</p>
            <DetailList className="mt-4" items={[
              ["Price per sqft", l.price_per_sqft == null ? null : formatRM(Math.round(l.price_per_sqft))], ["Negotiable", yn(l.negotiable)],
              ["First price", formatRM(l.original_price)], ["Price before", formatRM(l.previous_price)],
              ["Advertised value", formatRM(l.advertised_market_value)], ["Checked value", formatRM(l.estimated_market_value)],
            ]} />
          </Panel>
          <Panel title="Agent">
            <DetailList items={[["Name", l.agent_name], ["Agency", l.agency_name], ["REN", l.agent_ren], ["Direct from owner", yn(l.owner_direct)], ["Commission", l.commission], ["Phone", l.agent_phone && <a href={`tel:${l.agent_phone}`} className="inline-flex items-center gap-1 text-brand hover:underline"><Phone className="size-3" />{l.agent_phone}</a>]]} />
            {l.agent_phone ? (
              <div className="mt-4 grid gap-2">
                <AskLink ids={[l.id]} href={wa("availability")} className="bg-brand hover:bg-brand/90"><MessageCircle />Check availability</AskLink>
                <AskLink ids={[l.id]} href={wa("advertising")} variant="outline"><Megaphone />Ask to advertise</AskLink>
                <Button asChild variant="ghost"><Link href={`/master/agents/${l.agent_key}`}>All from this agent</Link></Button>
                <p className="text-xs text-muted-foreground">Opens WhatsApp with the message ready. You press send, then record the reply below.</p>
              </div>
            ) : <p className="mt-4 text-[13px] text-muted-foreground">Add the agent&apos;s phone number to message them on WhatsApp.</p>}
          </Panel>
          <Panel title="Agent's reply">
            <div className="space-y-4">
              <QuickSelect id={l.id} field="availability" label="Availability" value={l.availability} options={AVAILABILITIES} />
              <QuickSelect id={l.id} field="coa_status" label="Co-agency" value={l.coa_status} options={COA_STATUSES} />
              <QuickSelect id={l.id} field="ad_permission" label="Advertising permission" value={l.ad_permission} options={AD_PERMISSIONS} />
              <QuickSelect id={l.id} field="photo_permission" label="Photo permission" value={l.photo_permission} options={AD_PERMISSIONS} />
              <StillAvailable id={l.id} />
              <p className="text-xs text-muted-foreground">Last verified: {l.verified_at ? formatDateTime(l.verified_at) : "never"}{waiting && <><br />Asked {formatDateTime(l.asked_at!)}, waiting for a reply</>}</p>
            </div>
          </Panel>
        </div>
        <div className="min-w-0 space-y-5 lg:col-span-2">
          {suspected.length > 0 && (
            <Panel title="Is this the same property?">
              <ul className="space-y-5">{suspected.map((m) => <li key={m.id}><MatchCard l={m.row} reasons={m.reasons}><MatchButtons listing={l.id} others={[m.id]} name={m.row.code} /></MatchCard></li>)}</ul>
            </Panel>
          )}
          {same.length > 0 && (
            <Panel title="Same property, other listings">
              <ul className="space-y-5">{same.map((m) => <li key={m.id}><MatchCard l={m.row}><SeparateButton listing={l.id} other={m.id} /></MatchCard></li>)}</ul>
            </Panel>
          )}
          <Panel title="Property details" action={l.offer && <StatusBadge value={l.offer} />}>
            <DetailList blank="Unknown" className="sm:grid-cols-3" items={[
              ["Sale or rent", l.transaction_type], ["Type", [l.category, l.subtype].filter(Boolean).join(", ")], ["Storeys", l.storeys], ["Built-up", formatNumber(l.built_up_sqft, "sqft")], ["Land size", formatNumber(l.land_sqft, "sqft")], ["Land dimensions", l.land_dimensions],
              ["Bedrooms", l.bedrooms], ["Bathrooms", l.bathrooms], ["Car parks", l.parking], ["Floor level", l.floor_level], ["Furnishing", l.furnishing], ["Renovation", l.renovation], ["Condition", l.condition], ["Lot position", l.lot_position], ["Facing", l.facing],
              ["Tenure", l.tenure], ["Lease expiry", l.lease_expiry], ["Bumi status", l.bumi_status], ["Title", l.title_type], ["Maintenance fee", l.maintenance_fee == null ? null : `${formatRM(l.maintenance_fee)}/month`],
            ]} />
          </Panel>
          {!l.archived && !["Sold", "Rented", "Withdrawn"].includes(l.availability) && <BuyersWhoFit listing={{ ...l, bmv: sale.data?.discount }} />}
          <Panel title="Photos"><ListingPhotos id={l.id} photos={photos} allowed={l.photo_permission === "Allowed"} /></Panel>
          <Panel title="Location"><DetailList className="sm:grid-cols-3" items={[["Full address", l.full_address], ["Project", l.project_name], ["Street", l.street], ["Area", l.area], ["District", l.district], ["City", l.city], ["State", l.state], ["Postcode", l.postcode], ["Map", ext(l.maps_url, "Open in Google Maps")]]} /></Panel>
          <Panel title="Source">
            <DetailList className="sm:grid-cols-3" items={[["Channel", l.source_channel], ["Original message", ext(l.source_url, "Open message")], ["Date posted", formatDate(l.posted_on)], ["Date added", formatDateTime(l.created_at)], ["Last updated", formatDateTime(l.updated_at)], ["Video", ext(l.video_url, "Open video")]]} />
            {sources.data!.length > 0 && (
              <div className="mt-4 border-t pt-4"><h3 className="mb-2 text-xs text-muted-foreground">Also posted</h3>
                <ul className="space-y-1.5 text-sm">{sources.data!.map((x) => <li key={x.id} className="flex flex-wrap justify-between gap-x-3"><span className="min-w-0 break-words">{ext(x.source_url, x.source_channel ?? "Open message") ?? x.source_channel}</span><span className="text-muted-foreground">{formatDate(x.posted_on)}</span></li>)}</ul></div>
            )}
            {l.description && <p className="mt-4 border-t pt-4 text-sm leading-relaxed break-words whitespace-pre-line">{l.description}</p>}
          </Panel>
          <Panel title="Internal notes"><ListingNotes id={l.id} notes={notes.data ?? []} /></Panel>
          <Panel title="Duplicate"><MatchByCode listing={l.id} /></Panel>
          <Panel title="History">
            <div className="grid gap-6 sm:grid-cols-2">
              <div><h3 className="mb-2 text-xs text-muted-foreground">Price</h3><ul className="space-y-1.5 text-sm">{prices.data?.map((x) => <li key={x.id} className="flex justify-between gap-3"><span className="tabular-nums">{formatRM(x.price)}{x.price_type === "Rent" && "/month"}</span><span className="text-muted-foreground">{formatDate(x.created_at)}</span></li>)}{!prices.data?.length && <li className="text-muted-foreground">No price recorded</li>}</ul></div>
              <div><h3 className="mb-2 text-xs text-muted-foreground">Availability</h3><ul className="space-y-1.5 text-sm">{checks.data?.map((x) => <li key={x.id} className="flex justify-between gap-3"><span>{shown(x.availability)}</span><span className="text-muted-foreground">{formatDate(x.created_at)}</span></li>)}</ul></div>
            </div>
          </Panel>
        </div>
      </div>
    </>
  );
}
