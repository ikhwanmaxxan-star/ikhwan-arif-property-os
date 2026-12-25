"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Clapperboard, Download, FolderPlus, ImagePlus, Pause, Play, Share2 } from "lucide-react";
import { toast } from "sonner";
import { caption, daysToSell, rm, type Lang } from "@/lib/calc";
import { removeFiles, upload } from "@/lib/files";
import { SIZES, loadFonts, type Side, type Size } from "@/lib/poster";
import { HOOK, STYLES, drawReel, makeVideo, reelPlan, toPic, type Pic, type Reel, type Style } from "@/lib/reel";
import { MOST } from "@/lib/reel-plan";
import { createClient } from "@/lib/supabase/client";
import type { Media, Project, Settings } from "@/lib/types";
import { CaptionBox, Choice, ProjectPicker, loadImage, saveFile, shareFile, type Pickable } from "./studio-parts";
import { Field, ok, useSave } from "./ui";

type Photo = { id: string; src: string };
const clock = (s: number) => `0:${String(Math.floor(s)).padStart(2, "0")}`;

export function VideoStudio({ project: p, projects, media, settings: s }: { project: Project; projects: Pickable[]; media: Media[]; settings: Settings }) {
  const router = useRouter(), { busy: saving, run } = useSave(), canvas = useRef<HTMLCanvasElement>(null), at = useRef(0), stop = useRef(false), bar = useRef<HTMLInputElement>(null), clockText = useRef<HTMLSpanElement>(null);
  const [style, setStyle] = useState<Style>("blueprint"), [size, setSize] = useState<Size>("story"), [lang, setLang] = useState<Lang>("en"), [from, setFrom] = useState<"ready" | "signed">("ready"), [price, setPrice] = useState(false), [typed, setTyped] = useState<string | null>(null);
  const [added, setAdded] = useState<Record<Side, Photo[]>>({ before: [], after: [] }), [fonts, setFonts] = useState(false), [pics, setPics] = useState<Map<string, Pic>>(new Map()), [logo, setLogo] = useState<HTMLImageElement | null>(null);
  const [playing, setPlaying] = useState(true), [made, setMade] = useState<{ file: File; for: Reel } | null>(null), [progress, setProgress] = useState<number | null>(null);
  const photos = useMemo(() => { const of = (side: Side): Photo[] => [...media.filter((m) => m.kind === side).map((m) => ({ id: m.id, src: m.src! })), ...added[side]]; return { before: of("before"), after: of("after") }; }, [media, added]);
  const [chosen, setChosen] = useState<Record<Side, string[]>>(() => ({ before: photos.before.slice(0, 3).map((x) => x.id), after: photos.after.slice(0, 3).map((x) => x.id) }));
  const sold = p.status === "Terjual", days = daysToSell(p, from), signed = daysToSell(p, "signed"), choice = sold && signed !== null && signed !== daysToSell(p), hook = typed ?? HOOK[lang];
  const text = useMemo(() => caption(p, s, days, price, lang), [p, s, days, price, lang]);

  useEffect(() => { loadFonts().finally(() => { setFonts(true); if (matchMedia("(prefers-reduced-motion: reduce)").matches) setPlaying(false); }); }, []);
  useEffect(() => { if (s.logo) loadImage(s.logo).then(setLogo, () => toast.error("The logo could not be opened. Reload this page.")); }, [s.logo]);
  const wanted = useMemo(() => (["before", "after"] as const).flatMap((side) => chosen[side].map((id) => photos[side].find((x) => x.id === id)!)), [chosen, photos]);
  useEffect(() => {
    let live = true;
    for (const x of wanted) if (!pics.has(x.id)) loadImage(x.src).then((i) => { if (live) setPics((m) => (m.has(x.id) ? m : new Map(m).set(x.id, toPic(i)))); }, () => {
      if (!live) return;
      toast.error("One photo could not be opened. Use a JPG or PNG photo.");
      setChosen((c) => ({ before: c.before.filter((id) => id !== x.id), after: c.after.filter((id) => id !== x.id) }));
    });
    return () => { live = false; };
  }, [wanted, pics]);
  useEffect(() => () => { stop.current = true; }, []);

  const ready = fonts && (!s.logo || Boolean(logo)) && chosen.after.length > 0 && wanted.every((x) => pics.has(x.id));
  const reel = useMemo<Reel | null>(() => ready ? {
    style, height: SIZES.find((x) => x[0] === size)![2], before: chosen.before.map((id) => pics.get(id)!), after: chosen.after.map((id) => pics.get(id)!), logo, hook,
    copy: { sold, forSale: p.status === "Untuk Dijual", days, name: p.name, area: p.area, price: price && sold && p.sale_price ? rm(p.sale_price) : null, company: s.company, contact: s.phone ?? s.handle ?? "", lang },
  } : null, [ready, style, size, chosen, pics, logo, hook, sold, days, p, price, s, lang]);
  const length = reel ? reelPlan(reel).length : 0, file = made && made.for === reel ? made.file : null, working = progress !== null;

  useEffect(() => {
    const c = canvas.current?.getContext("2d"); if (!c || !reel) return;
    let frame = 0, last = performance.now(), shown = -1;
    const tick = (now: number) => {
      if (playing && !working) at.current = (at.current + Math.min(0.1, (now - last) / 1000)) % length;
      last = now;
      if (at.current >= length) at.current = 0;
      if (at.current !== shown) { shown = at.current; drawReel(c, reel, shown); if (bar.current) bar.current.value = String(shown); if (clockText.current) clockText.current.textContent = `${clock(shown)} / ${clock(length)}`; }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [reel, playing, working, length]);

  const toggle = (side: Side, id: string) => {
    const list = chosen[side];
    if (!list.includes(id) && list.length >= MOST) return toast(`A video takes up to ${MOST} ${side} photos. Untick one first.`);
    setChosen({ ...chosen, [side]: list.includes(id) ? list.filter((x) => x !== id) : [...list, id] });
  };
  const attach = (side: Side, files: File[]) => {
    const more = files.map((f) => ({ id: crypto.randomUUID(), src: URL.createObjectURL(f) }));
    setAdded((a) => ({ ...a, [side]: [...a[side], ...more] }));
    setChosen((c) => ({ ...c, [side]: [...c[side], ...more.map((x) => x.id)].slice(0, MOST) }));
  };
  const make = async () => {
    if (!reel) return;
    stop.current = false; setProgress(0);
    try {
      const f = await makeVideo(reel, `project-${p.no}-${style}-${size}`, setProgress, () => stop.current);
      if (f === null) toast.error("This browser cannot make videos. Update it, or use Chrome or Safari.");
      else if (f) { setMade({ file: f, for: reel }); toast.success("Video ready"); }
    } catch (e) { console.warn(e); toast.error("The video could not be made. Use fewer photos, or try on a laptop."); }
    finally { setProgress(null); }
  };
  const keep = () => run(async () => {
    const path = await upload(file!, p.id);
    try { await ok(createClient().from("media").insert({ project_id: p.id, kind: "video", path, caption: file!.name })); } catch (e) { await removeFiles([path]); throw e; }
  }, "Video saved to the project");
  const row = (side: Side, label: string) => (
    <div><p className="mb-1.5 text-sm font-medium">{label}</p><div className="flex gap-2 overflow-x-auto p-1">
      {photos[side].map((x) => { const n = chosen[side].indexOf(x.id) + 1; return (
        <button key={x.id} type="button" disabled={working} aria-label={`Use this ${side} photo`} aria-pressed={n > 0} onClick={() => toggle(side, x.id)} className="relative size-16 shrink-0 overflow-hidden rounded-[10px] opacity-50 aria-pressed:opacity-100 aria-pressed:outline-2 aria-pressed:outline-offset-2 aria-pressed:outline-lamp">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={x.src} alt="" className="size-full object-cover" />{n > 0 && <span className="num absolute top-1 left-1 flex size-5 items-center justify-center rounded-full bg-lamp text-xs font-bold text-lampink">{n}</span>}</button>); })}
      <label className={`flex size-16 shrink-0 cursor-pointer items-center justify-center rounded-[10px] border border-dashed border-field text-dim focus-within:outline-2 focus-within:outline-lamp hover:text-ink ${working ? "pointer-events-none opacity-50" : ""}`}><ImagePlus className="size-5" /><input type="file" multiple disabled={working} accept="image/*" className="sr-only" aria-label={`Attach ${side} photos`} onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ""; if (f.length) attach(side, f); }} /></label>
    </div></div>);

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:grid-rows-[auto_1fr]">
      <fieldset disabled={working} className="grid min-w-0 gap-5 lg:col-start-2">
        <ProjectPicker id={p.id} projects={projects} go={(id) => router.replace(`/poster?projek=${id}&jenis=video`)} />
        {row("before", "Before photos")}{row("after", "After photos")}
        <p className="-mt-2 text-[13px] text-dim">Photo 1 before turns into photo 1 after, and so on. Attached photos are used for this video only.</p>
        <Choice label="Style" items={STYLES} value={style} set={setStyle} />
      </fieldset>
      <div className="min-w-0 lg:col-start-1 lg:row-span-2 lg:row-start-1">
        <div className="panel px-4 py-6 sm:p-8">
          {chosen.after.length ? <>
            <canvas ref={canvas} width={1080} height={1920} role="img" aria-label={`Video preview of ${p.name}`} data-ready={Boolean(reel)} className="mx-auto block max-h-[70dvh] max-w-full rounded-[10px] outline outline-line" />
            <div className="mx-auto mt-4 flex max-w-md items-center gap-3"><button type="button" className="btn btn-icon bg-raised!" disabled={working} aria-label={playing ? "Pause" : "Play"} onClick={() => setPlaying(!playing)}>{playing ? <Pause className="size-4" /> : <Play className="size-4" />}</button>
              <input ref={bar} type="range" min={0} max={length || 1} step={0.01} defaultValue={0} disabled={working} aria-label="Position in the video" className="min-w-0 flex-1 accent-lamp" onChange={(e) => { setPlaying(false); at.current = Number(e.target.value); }} /><span ref={clockText} className="num text-sm text-dim">0:00</span></div>
          </> : <p className="py-16 text-center text-dim">Choose or attach at least one after photo to see the video.</p>}
        </div>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          {working ? <><p role="status" className="btn num pointer-events-none">Making the video, {Math.round(progress * 100)}%</p><button type="button" className="btn" onClick={() => { stop.current = true; }}>Cancel</button></>
            : file ? <><button type="button" className="btn btn-main" onClick={() => saveFile(file)}><Download className="size-4" />Download video</button><button type="button" className="btn" onClick={() => shareFile(file, text)}><Share2 className="size-4" />Share</button><button type="button" className="btn" disabled={saving} onClick={keep}><FolderPlus className="size-4" />{saving ? "Saving…" : "Save to project"}</button></>
            : <button type="button" className="btn btn-main" disabled={!reel} onClick={make}><Clapperboard className="size-4" />Make video</button>}
        </div>
        <p className="mt-3 text-center text-[13px] text-dim">{working ? "Keep this page open until it finishes." : file?.type === "video/webm" ? "This browser made a WebM file, which Instagram may refuse. Use Chrome or Safari for MP4." : "The video has no sound. Add a trending song in Instagram or TikTok when you post."}</p>
        <CaptionBox text={text} />
      </div>
      <fieldset disabled={working} className="grid min-w-0 content-start gap-5 lg:col-start-2">
        <Field label="Opening words" hint="Shown over the first before photo"><input value={hook} maxLength={60} onChange={(e) => setTyped(e.target.value)} className="field" /></Field>
        <Choice label="Size" items={SIZES} value={size} set={setSize} />
        <Choice label="Video and caption language" items={[["en", "English"], ["ms", "Malay"]] as const} value={lang} set={setLang} />
        {choice && <Choice label="Count days to sell" items={[["ready", "From finished"], ["signed", "From signing"]] as const} value={from} set={setFrom} />}
        {sold && <label className="flex items-center gap-3 text-sm font-medium"><input type="checkbox" checked={price} onChange={(e) => setPrice(e.target.checked)} className="size-5 accent-lamp" />Show sale price</label>}
        {!sold && <p className="text-sm text-dim">This project is not sold yet, so the video does not say Sold. Change the project&apos;s status once it is.</p>}
      </fieldset>
    </div>
  );
}
