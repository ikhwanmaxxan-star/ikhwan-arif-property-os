"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Copy as CopyIcon, Download, Share2 } from "lucide-react";
import { toast } from "sonner";
import { caption, daysToSell, rm, type Lang } from "@/lib/calc";
import { DESIGNS, SIZES, drawPoster, loadFonts, type Copy, type Design, type Focus, type Layout, type Side, type Size } from "@/lib/poster";
import type { Media, Project, Settings } from "@/lib/types";
import { Field } from "./ui";

const load = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => ok(i); i.onerror = no; i.src = src; });
const MIDDLE: Focus = { before: { x: 0.5, y: 0.5 }, after: { x: 0.5, y: 0.5 } };

export function PosterStudio({ project: p, projects, media, settings: s }: { project: Project; projects: { id: string; no: number; name: string; status: string }[]; media: Media[]; settings: Settings }) {
  const router = useRouter(), canvas = useRef<HTMLCanvasElement>(null), layout = useRef<Layout>(null), drag = useRef<{ side: Side; x: number; y: number } | null>(null);
  const [design, setDesign] = useState<Design>("split"), [size, setSize] = useState<Size>("post"), [from, setFrom] = useState<"ready" | "signed">("ready"), [price, setPrice] = useState(false), [lang, setLang] = useState<Lang>("en");
  const [pick, setPick] = useState<Partial<Record<Side, string>>>({}), [focus, setFocus] = useState(MIDDLE), [imgs, setImgs] = useState<Map<string, HTMLImageElement>>(new Map()), [ready, setReady] = useState(false);
  const chosen = (side: Side) => { const list = media.filter((m) => m.kind === side); return (list.find((m) => m.id === pick[side]) ?? list[0])?.src; };
  const before = chosen("before"), after = chosen("after"), days = daysToSell(p, from), sold = p.status === "Terjual", fromSigned = daysToSell(p, "signed"), choice = sold && fromSigned !== null && fromSigned !== daysToSell(p);
  const text = useMemo(() => caption(p, s, days, price, lang), [p, s, days, price, lang]);

  useEffect(() => { loadFonts().finally(() => setReady(true)); }, []);
  useEffect(() => {
    let live = true;
    for (const src of [before, after, s.logo]) if (src) load(src).then((i) => { if (live) setImgs((m) => (m.has(src) ? m : new Map(m).set(src, i))); }, () => { if (live) toast.error("One photo could not be opened. Reload this page."); });
    return () => { live = false; };
  }, [before, after, s.logo]);
  const get = (src?: string) => (src ? (imgs.get(src) ?? null) : null);
  const complete = ready && Boolean(get(before) && get(after)) && (!s.logo || Boolean(get(s.logo)));

  useEffect(() => {
    const c = canvas.current?.getContext("2d");
    if (!c || !ready) return;
    const copy: Copy = { sold, forSale: p.status === "Untuk Dijual", days, name: p.name, area: p.area, price: price && sold && p.sale_price ? rm(p.sale_price) : null, company: s.company, contact: s.phone ?? s.handle ?? "", lang };
    layout.current = drawPoster(c, { design, size, before: get(before), after: get(after), logo: get(s.logo), focus, copy });
  });

  const point = (e: React.PointerEvent) => { const r = canvas.current!.getBoundingClientRect(), k = canvas.current!.width / r.width; return { x: (e.clientX - r.left) * k, y: (e.clientY - r.top) * k }; };
  const move = (e: React.PointerEvent) => {
    const d = drag.current, l = layout.current; if (!d || !l) return;
    const q = point(e), img = get(d.side === "before" ? before : after), b = l[d.side]; if (!img) return;
    const k = Math.max(b.w / img.naturalWidth, b.h / img.naturalHeight), ox = img.naturalWidth * k - b.w, oy = img.naturalHeight * k - b.h, dx = q.x - d.x, dy = q.y - d.y;
    const clamp = (n: number) => Math.min(1, Math.max(0, n));
    setFocus((f) => ({ ...f, [d.side]: { x: ox > 1 ? clamp(f[d.side].x - dx / ox) : 0.5, y: oy > 1 ? clamp(f[d.side].y - dy / oy) : 0.5 } }));
    drag.current = { side: d.side, ...q };
  };
  const file = () => new Promise<File>((ok, no) => canvas.current!.toBlob((b) => (b ? ok(new File([b], `project-${p.no}-${design}-${size}.png`, { type: "image/png" })) : no(new Error("no image"))), "image/png"));
  const download = async () => {
    try { const f = await file(), a = document.createElement("a"); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
    catch { toast.error("The poster could not be saved. Reload the page and try again."); }
  };
  const share = async () => {
    try { const f = await file(); if (navigator.canShare?.({ files: [f] })) await navigator.share({ files: [f], text }); else { await download(); toast("This device cannot share directly, so the poster was downloaded."); } }
    catch (e) { if ((e as Error).name !== "AbortError") toast.error("Could not share. Use Download."); }
  };
  const thumbs = (side: Side, label: string) => { const list = media.filter((m) => m.kind === side), src = chosen(side); return (
    <div><p className="mb-1.5 text-sm font-medium">{label}</p>{list.length ? <div className="flex gap-2 overflow-x-auto p-1">{list.map((m) => <button key={m.id} type="button" aria-label={`Use this ${label.toLowerCase()} photo`} aria-pressed={m.src === src} onClick={() => { setPick({ ...pick, [side]: m.id }); setFocus({ ...focus, [side]: { x: 0.5, y: 0.5 } }); }} className="size-16 shrink-0 overflow-hidden rounded-[10px] aria-pressed:outline-2 aria-pressed:outline-offset-2 aria-pressed:outline-lamp">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={m.src} alt="" className="size-full object-cover" /></button>)}</div> : <p className="text-sm text-dim">None yet. <Link href={`/projek/${p.id}?tab=gambar`} className="text-ink underline underline-offset-4">Add photos</Link></p>}</div>); };
  const group = <T extends string>(label: string, items: readonly (readonly [T, string, ...unknown[]])[], value: T, set: (v: T) => void) => <div role="group" aria-label={label}><p className="mb-1.5 text-sm font-medium">{label}</p><div className="flex flex-wrap gap-1 rounded-3xl bg-panel p-1">{items.map(([k, l]) => <button key={k} type="button" aria-pressed={value === k} onClick={() => set(k)} className="chip flex-1 justify-center">{l}</button>)}</div></div>;

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:grid-rows-[auto_1fr]">
      <div className="grid gap-5 lg:col-start-2">
          <Field label="Project"><select value={p.id} onChange={(e) => router.replace(`/poster?projek=${e.target.value}`)} className="field">{projects.map((x) => <option key={x.id} value={x.id}>Project {x.no}, {x.name}{x.status === "Terjual" ? " (sold)" : ""}</option>)}</select></Field>
          {group("Design", DESIGNS, design, setDesign)}
          {group("Size", SIZES, size, setSize)}
          {group("Poster and caption language", [["en", "English"], ["ms", "Malay"]] as const, lang, setLang)}
      </div>
      <div className="lg:col-start-1 lg:row-span-2 lg:row-start-1">
        <div className="panel px-4 py-6 sm:p-8">
        <canvas ref={canvas} width={1080} height={1350} role="img" aria-label={`Poster ${p.name}`} data-ready={complete} className="mx-auto w-4/5 max-w-[30rem] outline outline-line cursor-grab touch-none rounded-[10px] active:cursor-grabbing sm:w-full"
          onPointerDown={(e) => { const q = point(e); drag.current = { side: layout.current?.hit(q.x, q.y) ?? "after", ...q }; e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={move} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }} />
        <p className="mt-3 text-center text-sm text-dim">Drag a photo on the poster to move it.</p>
        </div>
        <div className="mt-5 flex justify-center gap-2"><button type="button" className="btn btn-main" disabled={!complete} onClick={download}><Download className="size-4" />Download</button><button type="button" className="btn" disabled={!complete} onClick={share}><Share2 className="size-4" />Share</button></div>
        <section className="panel mt-6 p-5 sm:p-6"><div className="mb-2 flex items-center justify-between"><h2 className="font-bold">Caption</h2><button type="button" className="btn" onClick={() => navigator.clipboard.writeText(text).then(() => toast.success("Caption copied"), () => toast.error("Could not copy. Select the text and copy it yourself."))}><CopyIcon className="size-4" />Copy</button></div><p data-testid="caption" className="text-sm whitespace-pre-wrap">{text}</p></section>
      </div>
      <div className="grid content-start gap-5 lg:col-start-2">
          {thumbs("before", "Before")}{thumbs("after", "After")}
          {choice && group("Count days to sell", [["ready", "From finished"], ["signed", "From signing"]] as const, from, setFrom)}
          {sold && <label className="flex items-center gap-3 text-sm font-medium"><input type="checkbox" checked={price} onChange={(e) => setPrice(e.target.checked)} className="size-5 accent-lamp" />Show sale price</label>}
          {!sold && <p className="text-sm text-dim">This project is not sold yet, so the poster does not say Sold. Change the project&apos;s status once it is.</p>}
      </div>
    </div>
  );
}
