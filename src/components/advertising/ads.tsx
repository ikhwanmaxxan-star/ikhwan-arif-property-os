"use client";

import { useState } from "react";
import Link from "next/link";
import { Copy, MessageCircle, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { copyText } from "@/components/properties/controls";
import { StatusBadge } from "@/components/shared/display";
import { AreaField, FormErrors, readForm, SelectField, SubmitButton, TextField, useFormAction } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { adProblems, DEFAULT_TEMPLATES, type Secrets } from "@/lib/ads";
import { adPriceUpdated, saveAd, saveTemplate } from "@/lib/actions/ads";
import { AD_PLATFORMS, AD_STATUSES, type AdPlatform } from "@/lib/constants";
import { formatDate, isoDay } from "@/lib/format";
import type { Profile } from "@/lib/types";
import { cn } from "@/lib/utils";

function PlatformTabs({ value, onChange }: { value: AdPlatform; onChange: (p: AdPlatform) => void }) {
  return (
    <div role="group" aria-label="Platform" className="mb-4 flex flex-wrap gap-1.5">
      {AD_PLATFORMS.map((p) => <button key={p} type="button" aria-pressed={p === value} onClick={() => onChange(p)} className={cn("rounded-md border px-3 py-1.5 text-sm hover:bg-accent", p === value && "border-primary bg-primary text-primary-foreground hover:bg-primary")}>{p}</button>)}
    </div>
  );
}

export function CaptionEditor({ captions, me, secrets }: { captions: Record<AdPlatform, string>; me: Profile; secrets: Secrets }) {
  const [platform, setPlatform] = useState<AdPlatform>("Facebook");
  const [edited, setEdited] = useState<Partial<Record<AdPlatform, string>>>({});
  const text = edited[platform] ?? captions[platform];
  const { block, warn } = adProblems(text, me, secrets);
  return (
    <div>
      <PlatformTabs value={platform} onChange={setPlatform} />
      <Textarea aria-label={`${platform} text`} rows={18} value={text} onChange={(e) => setEdited({ ...edited, [platform]: e.target.value })} className="bg-card" />
      {block.length > 0 && <div role="alert" className="mt-3 rounded-lg bg-[#fdecea] px-4 py-3 text-sm text-[#9f1f15]"><p className="font-medium">Remove this before copying</p><ul>{block.map((b) => <li key={b}>{b}</li>)}</ul></div>}
      {warn.length > 0 && <ul className="mt-3 rounded-lg bg-[#fdf3e0] px-4 py-3 text-sm text-[#6b4000]">{warn.map((w) => <li key={w}>{w}</li>)}</ul>}
      <div className="mt-4 flex flex-wrap gap-2">
        <Button disabled={block.length > 0 || !text.trim()} onClick={() => copyText(text, `${platform} text copied`)}><Copy />Copy text</Button>
        {platform === "WhatsApp" && !block.length && <Button asChild variant="outline" className="bg-card"><a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer"><MessageCircle />Open WhatsApp</a></Button>}
        {edited[platform] !== undefined && <Button variant="ghost" onClick={() => setEdited({ ...edited, [platform]: undefined })}><RotateCcw />Undo my changes</Button>}
        <Button asChild variant="ghost"><Link href={`/advertising/templates?platform=${platform}`}>Edit template</Link></Button>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">You post it yourself. Changes here are for this ad only.</p>
    </div>
  );
}

export type AdRecord = { id: string; platform: string; status: string; effective_status: string; published_on: string | null; expires_on: string | null; url: string | null; attention: string[] };

export function AdDialog({ listing, platform, record }: { listing: string; platform: AdPlatform; record?: AdRecord }) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<string>("");
  const { pending, errors, run } = useFormAction();
  const now = status || record?.effective_status || "Not Advertised";
  const dated = now === "Published" || now === "Expired" || now === "Removed";
  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); setStatus(""); }}>
      <DialogTrigger asChild><Button size="sm" variant="outline" className="bg-card" aria-label={`Update ${platform}`}>Update</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>{platform}</DialogTitle><DialogDescription>This only keeps your record. Post or remove the ad on {platform} yourself.</DialogDescription></DialogHeader>
        <FormErrors errors={errors}>
          <form noValidate className="space-y-4" onSubmit={(e) => { e.preventDefault(); const v = readForm(e.currentTarget); run(() => saveAd({ ...v, listing_id: listing, platform }), () => { setOpen(false); toast.success(`${platform}: ${v.status}`); }); }}>
            <SelectField name="status" label="Status" options={AD_STATUSES} value={now} onChange={(e) => setStatus(e.target.value)} />
            {dated && (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextField type="date" name="published_on" label="Published on" defaultValue={record?.published_on ?? isoDay()} />
                  <TextField type="date" name="expires_on" label="Ad expires on" defaultValue={record?.expires_on ?? ""} />
                </div>
                <TextField name="url" label="Link to the ad" type="url" placeholder="https://" defaultValue={record?.url ?? ""} />
              </>
            )}
            <SubmitButton pending={pending}>Save</SubmitButton>
          </form>
        </FormErrors>
      </DialogContent>
    </Dialog>
  );
}

export function AdNote({ record }: { record: AdRecord }) {
  const { pending, run } = useFormAction();
  return (
    <>
      <p className="text-xs text-muted-foreground">
        {[record.published_on && `Published ${formatDate(record.published_on)}`, record.expires_on && `expires ${formatDate(record.expires_on)}`].filter(Boolean).join(", ")}
        {record.url && <> <a href={record.url} target="_blank" rel="noopener noreferrer" className="text-brand hover:underline">Open ad</a></>}
      </p>
      {record.attention.length > 0 && (
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          {record.attention.map((a) => <StatusBadge key={a} value={a} className="bg-[#fdf3e0] text-[#855000]" />)}
          {record.attention.includes("Price changed") && <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => adPriceUpdated(record.id), () => { toast.success("Price in the ad is up to date"); })}>I updated the ad</Button>}
        </div>
      )}
    </>
  );
}

export function TemplateEditor({ saved, start }: { saved: Partial<Record<AdPlatform, string>>; start: AdPlatform }) {
  const [platform, setPlatform] = useState(start);
  const { pending, errors, setErrors, run } = useFormAction();
  return (
    <div>
      <PlatformTabs value={platform} onChange={(p) => { setPlatform(p); setErrors({}); }} />
      <FormErrors errors={errors}>
        <form key={`${platform}${saved[platform] ?? ""}`} className="space-y-4" onSubmit={(e) => { e.preventDefault(); const v = readForm(e.currentTarget); run(() => saveTemplate(platform, v), () => { toast.success("Template saved"); }); }}>
          <AreaField name="body" label={`${platform} template`} rows={20} maxLength={4000} defaultValue={saved[platform] ?? DEFAULT_TEMPLATES[platform]} />
          <div className="flex flex-wrap gap-2">
            <SubmitButton pending={pending}>Save template</SubmitButton>
            {saved[platform] && <Button type="button" variant="ghost" disabled={pending} onClick={() => run(() => saveTemplate(platform, { body: "" }), () => { toast.success("Original template restored"); })}><RotateCcw />Restore original</Button>}
          </div>
        </form>
      </FormErrors>
    </div>
  );
}
