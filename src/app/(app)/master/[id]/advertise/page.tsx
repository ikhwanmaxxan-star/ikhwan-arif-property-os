import type { Metadata } from "next";
import Link from "next/link";
import { shortName } from "@/lib/short-name";
import { notFound } from "next/navigation";
import { CircleCheck, CircleX } from "lucide-react";
import { AdDialog, AdNote, CaptionEditor, type AdRecord } from "@/components/advertising/ads";
import { DownloadPhotos } from "@/components/advertising/photos";
import { PageHeader, Panel, StatusBadge } from "@/components/shared/display";
import { Button } from "@/components/ui/button";
import { adChecklist, DEFAULT_TEMPLATES, fillTemplate, secretsOf } from "@/lib/ads";
import { AD_PLATFORMS, type AdPlatform } from "@/lib/constants";
import { isoDay } from "@/lib/format";
import { signImages } from "@/lib/queries";
import { priceLabel } from "@/lib/share";
import { getProfile, requireUser } from "@/lib/supabase/server";
import { uuid } from "@/lib/validation";

export const metadata: Metadata = { title: "Advertise" };

export default async function AdvertisePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!uuid.safeParse(id).success) notFound();
  const { supabase } = await requireUser();
  const [listing, records, templates, me] = await Promise.all([
    supabase.from("master_listings").select("*").eq("id", id).maybeSingle(),
    supabase.from("advertising_view").select("id, platform, status, effective_status, published_on, expires_on, url, attention").eq("listing_id", id),
    supabase.from("ad_templates").select("platform, body"),
    getProfile(),
  ]);
  const error = [listing, records, templates].find((r) => r.error)?.error;
  if (error) throw new Error(error.message);
  const l = listing.data;
  if (!l) notFound();
  const own = l.property_id;
  const [owner, photoRows] = await Promise.all([
    own ? supabase.from("properties").select("owner_name, owner_phone, owner_email, expiry_date").eq("id", own).maybeSingle() : null,
    own ? supabase.from("property_images").select("id, is_main, storage_path").eq("property_id", own).order("is_main", { ascending: false }).order("sort_order")
      : supabase.from("master_photos").select("id, storage_path").eq("listing_id", id).order("created_at"),
  ]);
  if (owner?.error || photoRows.error) throw new Error((owner?.error ?? photoRows.error)!.message);
  const checks = adChecklist(l, Boolean(owner?.data?.expiry_date && owner.data.expiry_date < isoDay())), ready = checks.every((c) => c.ok);
  const photos = ready ? await signImages(photoRows.data.map((x) => ({ ...x, is_main: false }))) : [];
  const secrets = secretsOf({
    names: [l.agent_name, l.agency_name, owner?.data?.owner_name], phones: [l.agent_phone, owner?.data?.owner_phone], refs: [l.agent_ren, owner?.data?.owner_email],
  }, me);
  const saved = Object.fromEntries(templates.data!.map((t) => [t.platform, t.body])) as Partial<Record<AdPlatform, string>>;
  const captions = Object.fromEntries(AD_PLATFORMS.map((p) => [p, fillTemplate(saved[p] ?? DEFAULT_TEMPLATES[p], l, me, secrets)])) as Record<AdPlatform, string>;
  const back = own ? `/properties/${own}` : `/master/${id}`;
  return (
    <>
      <PageHeader title="Advertise" description={<><Link href={back} className="font-medium text-foreground hover:underline">{l.property_id ? l.title : shortName(l, l.description)}</Link> · {priceLabel(l)}</>}>
        <Button asChild variant="outline" className="bg-card"><Link href={back}>Back to listing</Link></Button>
      </PageHeader>
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="min-w-0 space-y-5 lg:col-span-2">
          {ready ? (
            <>
              {!me.phone && <p className="rounded-lg bg-warn-soft px-4 py-3 text-sm text-warn">Your phone number is not in the ad yet. <Link href="/settings" className="font-medium underline">Add it in Settings</Link>.</p>}
              <Panel title="Ad text"><CaptionEditor captions={captions} me={me} secrets={secrets} /></Panel>
              <Panel title="Photos">
                {photos.length ? (
                  <>
                    <ul className="mb-4 grid grid-cols-3 gap-2 sm:grid-cols-5">
                      {photos.map((p, i) => (
                        <li key={p.id} className="aspect-[4/3] overflow-hidden rounded-lg border bg-muted">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={p.thumb} alt={`Ad photo ${i + 1}`} className="size-full object-cover" />
                        </li>
                      ))}
                    </ul>
                    <DownloadPhotos urls={photos.map((p) => p.url)} code={l.code} />
                  </>
                ) : <p className="text-sm text-muted-foreground">No photos yet. <Link href={own ? `${back}/edit` : back} className="font-medium text-brand hover:underline">Add photos to the listing</Link></p>}
              </Panel>
            </>
          ) : (
            <Panel title="Not ready to advertise">
              <p className="text-sm text-muted-foreground">Ad text and photos open when everything here is ticked.</p>
              <Checks checks={checks} />
              <Button asChild className="mt-5"><Link href={back}>Open listing</Link></Button>
            </Panel>
          )}
        </div>
        <div className="min-w-0 space-y-5">
          {ready && <Panel title="Ready to advertise"><Checks checks={checks} className="mt-0" /></Panel>}
          <Panel title="Where it is advertised">
            <ul className="divide-y">
              {AD_PLATFORMS.map((p) => {
                const r = records.data!.find((x) => x.platform === p) as AdRecord | undefined;
                return (
                  <li key={p} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                    <div className="min-w-0 flex-1">
                      <p className="mb-1 flex flex-wrap items-center gap-2 text-sm font-medium">{p}<StatusBadge value={r?.effective_status ?? "Not Advertised"} /></p>
                      {r && <AdNote record={r} />}
                    </div>
                    <AdDialog listing={id} platform={p} record={r} />
                  </li>
                );
              })}
            </ul>
          </Panel>
        </div>
      </div>
    </>
  );
}

function Checks({ checks, className = "mt-4" }: { checks: ReturnType<typeof adChecklist>; className?: string }) {
  return (
    <ul className={`${className} space-y-3 text-sm`}>
      {checks.map((c) => (
        <li key={c.label} className="flex gap-2.5">
          {c.ok ? <CircleCheck className="mt-0.5 size-4 shrink-0 text-brand" aria-label="Done" /> : <CircleX className="mt-0.5 size-4 shrink-0 text-destructive" aria-label="Missing" />}
          <span>{c.label}{!c.ok && <span className="block text-[13px] text-muted-foreground">{c.fix}</span>}</span>
        </li>
      ))}
    </ul>
  );
}
