import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarDays, CheckSquare, ExternalLink, ImageIcon, Megaphone, Pencil, Plus, Radar } from "lucide-react";
import { EventDialog } from "@/components/calendar/event-dialog";
import { DeleteProperty, FavouriteButton, Gallery, ShareButtons, StatusSelect } from "@/components/properties/controls";
import { DetailList, EmptyState, PageHeader, Panel, StatusBadge } from "@/components/shared/display";
import { LinkPanel } from "@/components/shared/link-panel";
import { TaskDialog } from "@/components/tasks/task-dialog";
import { TaskItem } from "@/components/tasks/task-item";
import { Button } from "@/components/ui/button";
import { formatDate, formatDateTime, formatNumber, formatRM } from "@/lib/format";
import { asTasks, signImages } from "@/lib/queries";
import { marketingText, priceLabel } from "@/lib/share";
import { getProfile, requireUser } from "@/lib/supabase/server";
import type { Property } from "@/lib/types";
import { uuid } from "@/lib/validation";

type Props = { params: Promise<{ id: string }> };
export const metadata: Metadata = { title: "Property" };

const ext = (url: string | null, label: string) =>
  url && /^https?:\/\//i.test(url) ? <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-brand hover:underline">{label}<ExternalLink className="size-3" /></a> : null;

export default async function PropertyPage({ params }: Props) {
  const { id } = await params;
  if (!uuid.safeParse(id).success) notFound();
  const { supabase } = await requireUser();
  const [property, imageRows, links, tasks, events, profile, mirror] = await Promise.all([
    supabase.from("properties_view").select("*").eq("id", id).maybeSingle(),
    supabase.from("property_images").select("id, is_main, storage_path").eq("property_id", id).order("is_main", { ascending: false }).order("sort_order"),
    supabase.from("property_lead_relationships").select("id, relationship_type, leads(id, code, full_name, category, status)").eq("property_id", id).order("created_at", { ascending: false }),
    supabase.from("follow_up_tasks_view").select("*").eq("property_id", id).order("status", { ascending: false }).order("due_at").limit(20),
    supabase.from("calendar_events").select("id, title, event_type, starts_at").eq("property_id", id).gte("starts_at", new Date().toISOString()).order("starts_at").limit(5),
    getProfile(),
    supabase.from("master_listings").select("id").eq("property_id", id).maybeSingle(),
  ]);
  if (property.error) throw new Error(property.error.message);
  if (!property.data) notFound();
  const p = property.data as unknown as Property;
  const images = await signImages(imageRows.data ?? []);
  const self = { id: p.id, label: p.title, hint: p.code };
  return (
    <>
      <PageHeader title={p.title} description={
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs">{p.code}</span><span>{[p.project_name, p.area, p.state].filter(Boolean).join(", ")}</span>
          <StatusBadge value={p.effective_status} />
          {p.effective_listing_status !== "Active" && p.effective_listing_status !== p.effective_status && <StatusBadge value={p.effective_listing_status} />}
        </span>
      }>
        <FavouriteButton id={p.id} value={p.is_favourite} />
        <ShareButtons title={p.title} text={marketingText(p, profile)} />
        {mirror.data && <Button asChild variant="outline"><Link href={`/master/${mirror.data.id}/advertise`}><Megaphone />Advertise</Link></Button>}
        {mirror.data && p.asking_price && p.transaction_type !== "For Rent" && <Button asChild variant="outline"><Link href={`/radar/${mirror.data.id}`}><Radar />Compare price</Link></Button>}
        <Button asChild><Link href={`/properties/${p.id}/edit`}><Pencil />Edit</Link></Button>
        <DeleteProperty id={p.id} code={p.code} />
      </PageHeader>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="min-w-0 space-y-5 lg:col-span-2">
          {images.length ? <Gallery images={images} title={p.title} /> : (
            <EmptyState icon={ImageIcon} title="No photos yet" description="Listings with photos are easier to share.">
              <Button variant="outline" asChild><Link href={`/properties/${p.id}/edit`}>Add photos</Link></Button>
            </EmptyState>
          )}
          <p className="text-xl font-semibold lg:hidden">{priceLabel(p)}</p>
          <Panel title="Property details">
            <DetailList className="sm:grid-cols-3" items={[
              ["Transaction", p.transaction_type], ["Category", p.category], ["Type", `${p.property_type}, ${p.market_segment}`],
              ["Built-up", formatNumber(p.built_up_sqft, "sqft")], ["Land size", formatNumber(p.land_sqft, "sqft")], ["Floor level", p.floor_level],
              ["Bedrooms", p.bedrooms], ["Bathrooms", p.bathrooms], ["Parking", p.parking],
              ["Furnishing", p.furnishing], ["Condition", p.condition], ["Tenure", p.tenure],
              ["Title type", p.title_type], ["Maintenance fee", p.maintenance_fee == null ? null : `${formatRM(p.maintenance_fee)}/month`],
            ]} />
          </Panel>
          <Panel title="Description"><p className="text-sm leading-relaxed break-words whitespace-pre-line">{p.description || <span className="text-muted-foreground">No description yet.</span>}</p></Panel>
          <Panel title="Location">
            <DetailList className="sm:grid-cols-3" items={[
              ["Full address", p.full_address], ["Project", p.project_name], ["Building", p.building_name], ["Street", p.street], ["Area", p.area],
              ["City", p.city], ["State", p.state], ["Postcode", p.postcode], ["Map", ext(p.maps_url, "Open in Google Maps")],
            ]} />
          </Panel>
          <LinkPanel find="lead" ownerId={p.id} items={(links.data ?? []).flatMap((l) => l.leads ? [{ linkId: l.id, relationship: l.relationship_type, id: l.leads.id, title: l.leads.full_name, hint: `${l.leads.code} · ${l.leads.category}`, status: l.leads.status }] : [])} />
        </div>
        <div className="min-w-0 space-y-5">
          <Panel>
            <p className="mb-4 text-xl font-semibold max-lg:hidden">{priceLabel(p)}</p>
            <DetailList items={[
              ["Expected price", formatRM(p.expected_price)], ["Market value", formatRM(p.market_value)], ["Monthly installment", formatRM(p.monthly_installment)],
              ["Price per sqft", p.asking_price && p.built_up_sqft && p.transaction_type !== "For Rent" ? formatRM(Math.round(p.asking_price / p.built_up_sqft)) : null],
            ]} />
            <div className="mt-5 border-t pt-4"><p className="mb-1.5 text-xs text-muted-foreground">Update status</p><StatusSelect id={p.id} value={p.property_status} /></div>
          </Panel>
          <Panel title="Follow-ups and viewings" bodyClass="px-5 py-1" action={
            <span className="flex">
              <TaskDialog property={self} trigger={<Button size="icon-sm" variant="ghost" aria-label="Add follow-up" title="Add follow-up"><Plus /></Button>} />
              <EventDialog property={self} trigger={<Button size="icon-sm" variant="ghost" aria-label="Schedule viewing" title="Schedule viewing"><CalendarDays /></Button>} />
            </span>
          }>
            {!tasks.data?.length && !events.data?.length ? <EmptyState compact icon={CheckSquare} title="Nothing scheduled" /> : (
              <ul className="divide-y">
                {events.data?.map((e) => (
                  <li key={e.id} className="flex items-start gap-3 py-3 text-sm"><CalendarDays className="mt-0.5 size-4 text-muted-foreground" />
                    <Link href={`/calendar?view=day&date=${new Date(Date.parse(e.starts_at) + 288e5).toISOString().slice(0, 10)}`} className="min-w-0 hover:underline"><span className="block font-medium break-words">{e.title}</span><span className="text-xs text-muted-foreground">{e.event_type}, {formatDateTime(e.starts_at)}</span></Link>
                  </li>
                ))}
                {asTasks(tasks.data).map((t) => <TaskItem key={t.id} task={t} compact />)}
              </ul>
            )}
          </Panel>
          <Panel title="Owner"><DetailList items={[
            ["Name", p.owner_name], ["Verification", <StatusBadge key="v" value={p.ownership_verification} />],
            ["Phone", p.owner_phone && <a className="text-brand hover:underline" href={`tel:${p.owner_phone}`}>{p.owner_phone}</a>],
            ["Email", p.owner_email && <a className="text-brand hover:underline" href={`mailto:${p.owner_email}`}>{p.owner_email}</a>],
          ]} /></Panel>
          <Panel title="Listing"><DetailList items={[
            ["Listing status", p.effective_listing_status], ["Source", p.listing_source], ["Date added", formatDate(p.date_added)], ["Expires", formatDate(p.expiry_date)],
            ["Last updated", formatDateTime(p.updated_at)], ["Video", ext(p.video_url, "Open video")],
          ]} />
            {p.marketing_notes && <div className="mt-4 border-t pt-4"><p className="text-xs text-muted-foreground">Marketing notes</p><p className="mt-1 text-sm break-words whitespace-pre-line">{p.marketing_notes}</p></div>}
          </Panel>
        </div>
      </div>
    </>
  );
}
