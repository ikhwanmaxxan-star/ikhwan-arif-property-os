"use client";

import Link from "next/link";
import { useState } from "react";
import { Copy, ExternalLink, Play, Share2 } from "lucide-react";
import { toast } from "sonner";
import { readRM, type Lang } from "@/lib/calc";
import { makeSlug, type Listing } from "@/lib/listing";
import { createClient } from "@/lib/supabase/client";
import type { Media, Project } from "@/lib/types";
import { Field, Money, ok, useSave } from "./ui";

/** Sets up the public sale page of one project. */
export function ListingForm({ p, l, media, phone }: { p: Project; l: Listing | null; media: Media[]; phone: string | null }) {
  const { busy, run } = useSave(), usable = media.filter((m) => m.src || m.url), of = (k: Media["kind"]) => usable.filter((m) => m.kind === k);
  const [picked, setPicked] = useState<string[]>(() => (l ? l.media.filter((id) => usable.some((m) => m.id === id)) : [...of("after").slice(0, 12), ...of("before").slice(0, 1)].map((m) => m.id)));
  const link = () => `${location.origin}/unit/${l!.slug}`;
  const copy = async () => { try { await navigator.clipboard.writeText(link()); toast.success("Link copied"); } catch { toast.error("Could not copy. Open the page and copy the link from the browser."); } };
  const share = async () => { try { if (navigator.share) await navigator.share({ title: l!.title, url: link() }); else await copy(); } catch { /* The person closed the share sheet. */ } };
  const save = (form: HTMLFormElement) => run(async () => {
    const f = new FormData(form), text = (k: string) => String(f.get(k) ?? "").trim(), open = f.get("open") === "on";
    const whole = (k: string, label: string, max: number) => { const v = text(k).replace(/,/g, ""); if (!v) return null; if (!/^\d+$/.test(v) || Number(v) > max) throw new Error(`${label} is not valid. Use a whole number, for example 3.`); return Number(v); };
    if (!text("title")) throw new Error("Enter a title for the page.");
    const price = text("price") ? readRM(text("price")) : null;
    if (text("price") && !price) throw new Error("The price is not valid. Example: 430,000");
    if (picked.length > 40) throw new Error("Choose at most 40 photos and videos.");
    if (open && !usable.some((m) => m.kind !== "video" && picked.includes(m.id))) throw new Error("Choose at least one photo before opening the page.");
    await ok(createClient().from("listings").upsert({ project_id: p.id, slug: l?.slug ?? makeSlug(text("title")), open, title: text("title"), price, beds: whole("beds", "Bedrooms", 50), baths: whole("baths", "Bathrooms", 50), sqft: whole("sqft", "Size", 1000000) || null, about: text("about") || null, lang: text("lang") as Lang, media: picked }));
  }, "Sale page saved");
  const pick = (title: string, hint: string, list: Media[]) => list.length > 0 && (
    <fieldset><legend className="text-sm font-medium">{title}</legend><p className="mt-0.5 mb-2.5 text-[13px] text-dim">{hint}</p>
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">{list.map((m, i) => {
        const on = picked.includes(m.id), rank = picked.filter((id) => list.some((x) => x.id === id)).indexOf(m.id) + 1;
        return <button key={m.id} type="button" aria-pressed={on} aria-label={`${title} ${i + 1}`} onClick={() => setPicked(on ? picked.filter((x) => x !== m.id) : [...picked, m.id])} className={`relative aspect-square overflow-hidden rounded-xl bg-raised ${on ? "outline-2 outline-offset-2 outline-lamp" : "opacity-45"}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {m.kind === "video" ? <span className="flex size-full flex-col items-center justify-center gap-1 p-1 text-[11px] text-dim"><Play className="size-5" /><span className="w-full truncate">{m.caption ?? "Link"}</span></span> : <img src={m.src} alt="" loading="lazy" className="size-full object-cover" />}
          {on && <span className="num absolute top-1 left-1 flex size-6 items-center justify-center rounded-full bg-lamp text-xs font-bold text-lampink">{rank}</span>}</button>;
      })}</div></fieldset>);
  return (
    <section className="max-w-3xl">
      {l?.open ? <div className="panel mb-8 p-5 sm:p-6"><h2 className="text-xl font-semibold">Anyone with the link can see this page</h2><p className="mt-1.5 text-sm break-all text-dim">/unit/{l.slug}</p>
        <div className="mt-4 flex flex-wrap gap-2"><button type="button" className="btn btn-main" onClick={share}><Share2 className="size-4" />Share</button><button type="button" className="btn" onClick={copy}><Copy className="size-4" />Copy link</button><a href={`/unit/${l.slug}`} target="_blank" className="btn"><ExternalLink className="size-4" />Open page</a></div></div>
        : <div className="mb-8"><h2 className="text-xl font-semibold">Sale page for buyers</h2><p className="mt-1.5 text-dim">{l ? "This page is closed. Its link shows nothing until you open it." : "One link with the photos, price and a WhatsApp button. Nothing is public until you open it."}</p></div>}
      {!phone && <p role="status" className="mb-6 rounded-xl bg-raised px-4 py-3 text-sm text-lamp">Buyers cannot reach you yet. <Link href="/tetapan" className="underline underline-offset-4">Add your phone in Settings</Link> to show the WhatsApp button.</p>}
      <form className="grid gap-6" onSubmit={(e) => { e.preventDefault(); save(e.currentTarget); }}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Page title" className="sm:col-span-2"><input name="title" required maxLength={120} defaultValue={l?.title ?? p.name} className="field" /></Field>
          <Field label="Price shown to buyers" hint="Leave it empty to show Ask us for the price"><Money name="price" defaultValue={(l ? l.price : p.target_price) ?? ""} /></Field>
          <Field label="Page language"><select name="lang" defaultValue={l?.lang ?? "en"} className="field"><option value="en">English</option><option value="ms">Malay</option></select></Field>
          <div className="grid grid-cols-3 gap-3 sm:col-span-2"><Field label="Bedrooms"><input name="beds" inputMode="numeric" defaultValue={l?.beds ?? ""} className="field num" /></Field><Field label="Bathrooms"><input name="baths" inputMode="numeric" defaultValue={l?.baths ?? ""} className="field num" /></Field><Field label="Size (sq ft)"><input name="sqft" inputMode="numeric" defaultValue={l?.sqft ?? ""} className="field num" /></Field></div>
          <Field label="About this house" className="sm:col-span-2" hint="What was renewed, what is nearby, freehold or leasehold"><textarea name="about" rows={5} maxLength={3000} defaultValue={l?.about ?? ""} className="field" /></Field>
        </div>
        {pick("After photos", "Tap to add or remove. Number 1 is the main photo.", of("after"))}
        {pick("Before photos", "Number 1 is compared with the main photo.", of("before"))}
        {pick("Videos", "Tap to add or remove.", of("video"))}
        {!usable.length && <p className="panel px-5 py-10 text-center text-dim">Add photos to this project first.</p>}
        <label className="panel flex cursor-pointer items-start gap-3 p-5"><input type="checkbox" name="open" defaultChecked={l?.open ?? false} className="mt-1 size-5 accent-[#f4b94a]" /><span><span className="font-semibold">Open this page to anyone with the link</span><span className="mt-0.5 block text-sm text-dim">Buyers see the details on this form, the area, the house type, and your company name, phone, social media and logo. They never see the owner, the address, the net price, your costs or your profit.</span></span></label>
        <button className="btn btn-main justify-self-start" disabled={busy}>Save sale page</button>
      </form>
    </section>
  );
}
