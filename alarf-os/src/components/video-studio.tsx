"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Clapperboard, Download, Film, FolderPlus, ImagePlus, Music, Pause, Play, Share2, Trash2, Volume2, VolumeX } from "lucide-react";
import { toast } from "sonner";
import { caption, daysToSell, rm, type Lang } from "@/lib/calc";
import { removeFiles, upload } from "@/lib/files";
import { SIZES, loadFonts, type Side, type Size } from "@/lib/poster";
import { CALL, HOOK, STYLES, clipAt, drawReel, makeVideo, readClip, reelPlan, toPic, type Pic, type Reel, type Style } from "@/lib/reel";
import { CLIPS, CLIP_LENGTH, LONGEST, MOST, arrange, photoShots, type Shot } from "@/lib/reel-plan";
import { checkSong, mixSound } from "@/lib/reel-sound";
import { createClient } from "@/lib/supabase/client";
import type { Media, Project, Settings } from "@/lib/types";
import { CaptionBox, Choice, ProjectPicker, loadImage, saveFile, shareFile, type Pickable } from "./studio-parts";
import { Field, ok, useSave } from "./ui";

type Photo = { id: string; src: string };
type Take = { id: string; file: File; view: HTMLVideoElement; thumb: string; width: number; height: number; duration: number; hasSound: boolean; from: number; length: number; sound: boolean; whole: boolean };
type Song = { file: File; duration: number; from: number; volume: number };
const seconds = (n: number) => `${n.toFixed(1)}s`;
/** A clip that plays without sound, only to be drawn. Playing it once makes phones load its first picture. */
function toView(file: File) {
  const v = document.createElement("video"); v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = URL.createObjectURL(file);
  v.play().then(() => v.pause(), () => {});
  return v;
}
const drop = (v: HTMLVideoElement) => { v.pause(); URL.revokeObjectURL(v.src); v.removeAttribute("src"); v.load(); };
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export function VideoStudio({ project: p, projects, media, settings: s }: { project: Project; projects: Pickable[]; media: Media[]; settings: Settings }) {
  const router = useRouter(), { busy: saving, run } = useSave(), canvas = useRef<HTMLCanvasElement>(null), at = useRef(0), stop = useRef(false), bar = useRef<HTMLInputElement>(null), clockText = useRef<HTMLSpanElement>(null);
  const [style, setStyle] = useState<Style>("blueprint"), [size, setSize] = useState<Size>("story"), [lang, setLang] = useState<Lang>("en"), [from, setFrom] = useState<"ready" | "signed">("ready"), [price, setPrice] = useState(false), [typed, setTyped] = useState<string | null>(null);
  const [added, setAdded] = useState<Record<Side, Photo[]>>({ before: [], after: [] }), [fonts, setFonts] = useState(false), [pics, setPics] = useState<Map<string, Pic>>(new Map()), [logo, setLogo] = useState<HTMLImageElement | null>(null);
  const [takes, setTakes] = useState<Take[]>([]), [order, setOrder] = useState<string[]>([]), [texts, setTexts] = useState<Record<string, string>>({}), [song, setSong] = useState<Song | null>(null), [ending, setEnding] = useState<string | null>(null), [reading, setReading] = useState(false), [loud, setLoud] = useState(false);
  const views = useRef<Take[]>([]), audio = useRef<AudioContext | null>(null), mix = useRef<AudioBuffer | null>(null);
  const [playing, setPlaying] = useState(true), [made, setMade] = useState<{ file: File; for: Reel } | null>(null), [progress, setProgress] = useState<number | null>(null);
  const photos = useMemo(() => { const of = (side: Side): Photo[] => [...media.filter((m) => m.kind === side).map((m) => ({ id: m.id, src: m.src! })), ...added[side]]; return { before: of("before"), after: of("after") }; }, [media, added]);
  const [chosen, setChosen] = useState<Record<Side, string[]>>(() => ({ before: photos.before.slice(0, 3).map((x) => x.id), after: photos.after.slice(0, 3).map((x) => x.id) }));
  const sold = p.status === "Terjual", days = daysToSell(p, from), signed = daysToSell(p, "signed"), choice = sold && signed !== null && signed !== daysToSell(p), hook = typed ?? HOOK[lang], call = ending ?? CALL[lang];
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
  useEffect(() => { views.current = takes; }, [takes]);
  useEffect(() => () => { stop.current = true; views.current.forEach((x) => drop(x.view)); audio.current?.close(); }, []);

  // Every photo pair and clip is one step, known by its own id, so the order and words stay with it.
  const steps = useMemo(() => {
    const all = new Map<string, Shot>(photoShots(chosen.before.length, chosen.after.length).map((x, i) => [chosen.after[i], x]));
    takes.forEach((x, i) => all.set(x.id, { kind: "clip", clip: i, length: x.length }));
    return arrange(order, [...all.keys()]).map((id) => ({ id, shot: all.get(id)! }));
  }, [chosen, takes, order]);

  const ready = fonts && (!s.logo || Boolean(logo)) && steps.length > 0 && wanted.every((x) => pics.has(x.id));
  const reel = useMemo<Reel | null>(() => ready ? {
    style, height: SIZES.find((x) => x[0] === size)![2], before: chosen.before.map((id) => pics.get(id)!), after: chosen.after.map((id) => pics.get(id)!), logo, hook, call, steps: steps.map((x) => x.shot), texts: steps.map((x) => texts[x.id] ?? ""), clips: takes, music: song,
    copy: { sold, forSale: p.status === "Untuk Dijual", days, name: p.name, area: p.area, price: price && sold && p.sale_price ? rm(p.sale_price) : null, company: s.company, contact: s.phone ?? s.handle ?? "", lang },
  } : null, [ready, style, size, chosen, pics, logo, hook, call, steps, texts, takes, song, sold, days, p, price, s, lang]);
  const length = reel ? reelPlan(reel).length : 0, file = made && made.for === reel ? made.file : null, working = progress !== null, silent = !song && !takes.some((x) => x.sound), tooLong = length > LONGEST;

  // The preview plays the same mix that goes into the file.
  useEffect(() => {
    mix.current = null; if (!loud || !reel || silent || tooLong) return;
    let live = true;
    const wait = setTimeout(() => mixSound(reel).then((b) => { if (live) mix.current = b; }, (e) => { console.warn(e); if (live) toast.error("The sound could not be prepared. Try another song or clip."); }), 400);
    return () => { live = false; clearTimeout(wait); };
  }, [loud, reel, silent, tooLong]);
  useEffect(() => {
    const c = canvas.current?.getContext("2d"); if (!c || !reel) return;
    const { scenes } = reelPlan(reel), clips = views.current; let frame = 0, last = performance.now(), shown = -1, heard: { node: AudioBufferSourceNode; buffer: AudioBuffer; from: number } | null = null;
    const quiet = () => { heard?.node.stop(); heard = null; };
    const tick = (now: number) => {
      const run = playing && !working;
      if (run) at.current = (at.current + Math.min(0.1, (now - last) / 1000)) % length;
      last = now;
      if (at.current >= length) at.current = 0;
      const time = at.current, on = clipAt(reel, scenes, time), a = audio.current;
      clips.forEach((x, i) => {
        const v = x.view, s = scenes.find((y) => y.kind === "clip" && y.clip === i); if (!s || v.readyState < 1 || v.seeking) return;
        if (on?.clip === i) {
          if (on.moving && run) { if (Math.abs(v.currentTime - on.at) > 0.3) v.currentTime = on.at; if (v.paused) v.play().catch(() => {}); }
          else { if (!v.paused) v.pause(); if (Math.abs(v.currentTime - on.at) > 0.05 && on.at < v.duration - 0.05) v.currentTime = on.at; }
        } else { if (!v.paused) v.pause(); if ((time < s.start || time > s.start + s.length + 0.6) && Math.abs(v.currentTime - x.from) > 0.05) v.currentTime = x.from; }
      });
      if (!run || !loud || !a || !mix.current) quiet();
      else if (!heard || heard.buffer !== mix.current || Math.abs(a.currentTime - heard.from - time) > 0.2) {
        quiet(); const node = a.createBufferSource(); node.buffer = mix.current; node.connect(a.destination); node.start(0, time); heard = { node, buffer: mix.current, from: a.currentTime - time };
      }
      if (time !== shown || clips.length) { shown = time; drawReel(c, reel, time, (i) => (clips[i].view.readyState >= 2 ? clips[i].view : null)); if (bar.current) bar.current.value = String(time); if (clockText.current) clockText.current.textContent = `${clock(time)} / ${clock(length)}`; }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(frame); quiet(); clips.forEach((x) => x.view.pause()); };
  }, [reel, playing, working, length, loud]);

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
  const film = async (files: File[]) => {
    if (files.length > CLIPS - takes.length) toast(`A video takes up to ${CLIPS} clips.`);
    setReading(true);
    for (const f of files.slice(0, CLIPS - takes.length)) {
      const got = await readClip(f);
      if (!got) { toast.error(`${f.name} could not be read. Try Chrome or Safari, or save the clip as MP4.`); continue; }
      setTakes((x) => [...x, { ...got, id: crypto.randomUUID(), file: f, view: toView(f), from: 0, length: Math.min(4, got.duration), sound: got.hasSound, whole: false }]);
    }
    setReading(false);
  };
  const change = (id: string, to: Partial<Take>) => setTakes((all) => all.map((x) => (x.id === id ? { ...x, ...to } : x)));
  const cut = (x: Take) => { setTakes((all) => all.filter((y) => y.id !== x.id)); drop(x.view); };
  const move = (i: number, by: number) => { const ids = steps.map((x) => x.id); [ids[i], ids[i + by]] = [ids[i + by], ids[i]]; setOrder(ids); };
  const pickSong = async (f: File) => { try { setSong({ file: f, duration: await checkSong(f), from: 0, volume: 0.7 }); } catch { toast.error("That song could not be opened. Use an MP3 or M4A file."); } };
  const listen = () => { audio.current ??= new AudioContext(); void audio.current.resume(); setLoud(!loud); };
  const make = async () => {
    if (!reel) return;
    stop.current = false; setProgress(0);
    try {
      const f = await makeVideo(reel, `project-${p.no}-${style}-${size}`, setProgress, () => stop.current);
      if (f === null) toast.error("This browser cannot make videos. Update it, or use Chrome or Safari.");
      else if (f) { setMade({ file: f, for: reel }); toast.success("Video ready"); }
    } catch (e) { console.warn(e); toast.error("The video could not be made. Use shorter or fewer clips, or try on a laptop."); }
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
      <label className={`relative flex size-16 shrink-0 cursor-pointer items-center justify-center rounded-[10px] border border-dashed border-field text-dim focus-within:outline-2 focus-within:outline-lamp hover:text-ink ${working ? "pointer-events-none opacity-50" : ""}`}><ImagePlus className="size-5" /><input type="file" multiple disabled={working} accept="image/*" className="sr-only" aria-label={`Attach ${side} photos`} onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ""; if (f.length) attach(side, f); }} /></label>
    </div></div>);

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:grid-rows-[auto_1fr]">
      <fieldset disabled={working} className="grid min-w-0 gap-5 lg:col-start-2">
        <ProjectPicker id={p.id} projects={projects} go={(id) => router.replace(`/poster?projek=${id}&jenis=video`)} />
        {row("before", "Before photos")}{row("after", "After photos")}
        <p className="-mt-2 text-[13px] text-dim">Photo 1 before turns into photo 1 after, and so on.</p>
        <div><p className="mb-1.5 text-sm font-medium">Your clips</p><label className={`btn w-full cursor-pointer justify-center focus-within:outline-2 focus-within:outline-lamp ${reading || working ? "pointer-events-none opacity-50" : ""}`}><Film className="size-4" />{reading ? "Reading clips…" : "Attach clips"}<input type="file" multiple disabled={working || reading} accept="video/*" className="sr-only" aria-label="Attach clips" onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ""; if (f.length) void film(f); }} /></label>
          <p className="mt-1.5 text-[13px] text-dim">Attached photos, clips and music stay on this device and are used for this video only.</p></div>
        <Choice label="Style" items={STYLES} value={style} set={setStyle} />
      </fieldset>
      <div className="min-w-0 lg:sticky lg:top-6 lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:self-start">
        <div className="panel px-4 py-6 sm:p-8">
          {steps.length ? <>
            <canvas ref={canvas} width={1080} height={1920} role="img" aria-label={`Video preview of ${p.name}`} data-ready={Boolean(reel)} className="mx-auto block max-h-[70dvh] max-w-full rounded-[10px] outline outline-line" />
            <div className="mx-auto mt-4 flex max-w-md items-center gap-3"><button type="button" className="btn btn-icon bg-raised!" disabled={working} aria-label={playing ? "Pause" : "Play"} onClick={() => setPlaying(!playing)}>{playing ? <Pause className="size-4" /> : <Play className="size-4" />}</button>
              <input ref={bar} type="range" min={0} max={length || 1} step={0.01} defaultValue={0} disabled={working} aria-label="Position in the video" className="min-w-0 flex-1 accent-lamp" onChange={(e) => { setPlaying(false); at.current = Number(e.target.value); }} /><span ref={clockText} className="num text-sm text-dim">0:00</span>{!silent && <button type="button" className="btn btn-icon bg-raised!" aria-label={loud ? "Turn sound off" : "Turn sound on"} disabled={working} onClick={listen}>{loud ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}</button>}</div>
          </> : <p className="py-16 text-center text-dim">Attach a clip, or choose at least one after photo, to see the video.</p>}
        </div>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          {working ? <><p role="status" className="btn num pointer-events-none">Making the video, {Math.round(progress * 100)}%</p><button type="button" className="btn" onClick={() => { stop.current = true; }}>Cancel</button></>
            : file ? <><button type="button" className="btn btn-main" onClick={() => saveFile(file)}><Download className="size-4" />Download video</button><button type="button" className="btn" onClick={() => shareFile(file, text)}><Share2 className="size-4" />Share</button><button type="button" className="btn" disabled={saving} onClick={keep}><FolderPlus className="size-4" />{saving ? "Saving…" : "Save to project"}</button></>
            : <button type="button" className="btn btn-main" disabled={!reel || tooLong || reading} onClick={make}><Clapperboard className="size-4" />Make video</button>}
        </div>
        <p className="mt-3 text-center text-[13px] text-dim">{tooLong ? `This video is ${Math.round(length)} seconds. Shorten the clips to stay within ${LONGEST} seconds.` : working ? "Keep this page open until it finishes." : file?.type === "video/webm" ? "This browser made a WebM file, which Instagram may refuse. Use Chrome or Safari for MP4." : silent ? "This video has no sound. Attach a song here, or add one in Instagram or TikTok when you post." : length > 60 ? "Short ads hold attention better. Try to stay under 30 seconds." : null}</p>
        <CaptionBox text={text} />
      </div>
      <fieldset disabled={working} className="grid min-w-0 content-start gap-5 lg:col-start-2">
        {steps.length > 0 && <section aria-label="Running order"><h2 className="mb-1.5 text-sm font-medium">Running order</h2><ol className="grid gap-2">{steps.map(({ id, shot }, i) => {
          const x = takes.find((y) => y.id === id), label = x ? "Clip" : shot.kind === "pair" ? "Before to after" : "After photo", n = i + 1;
          return (
            <li key={id} className="grid gap-3 rounded-[14px] bg-panel p-3">
              <div className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={x?.thumb ?? photos.after.find((y) => y.id === id)?.src} alt="" className="size-12 shrink-0 rounded-lg object-cover" />
                <p className="min-w-0 flex-1 text-sm"><span className="font-medium">{n}. {label}</span><span className="block truncate text-[13px] text-dim">{x ? x.file.name : "From your photos"}</span></p>
                <button type="button" className="btn btn-icon bg-raised!" aria-label={`Move ${n} up`} disabled={!i} onClick={() => move(i, -1)}><ArrowUp className="size-4" /></button><button type="button" className="btn btn-icon bg-raised!" aria-label={`Move ${n} down`} disabled={n === steps.length} onClick={() => move(i, 1)}><ArrowDown className="size-4" /></button>
              </div>
              <input value={texts[id] ?? ""} maxLength={80} aria-label={`Words on ${n}`} placeholder={x ? "Words on this clip (optional)" : "Words here (optional)"} className="field" onChange={(e) => setTexts({ ...texts, [id]: e.target.value })} />
              {x && <>
                <label className="grid gap-1 text-[13px] text-dim"><span className="flex justify-between">Start at<span className="num">{seconds(x.from)}</span></span><input type="range" aria-label={`Start of ${n}`} min={0} max={Math.max(0, x.duration - 1)} step={0.1} value={x.from} className="accent-lamp" onChange={(e) => { const from = Number(e.target.value); change(id, { from, length: Math.min(x.length, x.duration - from) }); }} /></label>
                <label className="grid gap-1 text-[13px] text-dim"><span className="flex justify-between">Length<span className="num">{seconds(x.length)}</span></span><input type="range" aria-label={`Length of ${n}`} min={Math.min(1, x.duration)} max={Math.min(CLIP_LENGTH, x.duration - x.from)} step={0.1} value={x.length} className="accent-lamp" onChange={(e) => change(id, { length: Number(e.target.value) })} /></label>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
                  {x.hasSound && <label className="flex items-center gap-2"><input type="checkbox" checked={x.sound} onChange={(e) => change(id, { sound: e.target.checked })} className="size-5 accent-lamp" />Keep sound</label>}
                  <label className="flex items-center gap-2"><input type="checkbox" checked={x.whole} onChange={(e) => change(id, { whole: e.target.checked })} className="size-5 accent-lamp" />Show all of it</label>
                  <button type="button" className="btn btn-icon ml-auto bg-raised!" aria-label={`Remove clip ${n}`} onClick={() => cut(x)}><Trash2 className="size-4" /></button>
                </div></>}
            </li>); })}</ol></section>}
        <div><p className="mb-1.5 text-sm font-medium">Music</p>
          {song ? <div className="grid gap-3 rounded-[14px] bg-panel p-3"><div className="flex items-center gap-3"><Music className="size-4 shrink-0 text-lamp" /><p className="min-w-0 flex-1 truncate text-sm">{song.file.name}</p><button type="button" className="btn btn-icon bg-raised!" aria-label="Remove music" onClick={() => setSong(null)}><Trash2 className="size-4" /></button></div>
            <label className="grid gap-1 text-[13px] text-dim"><span className="flex justify-between">Start the song at<span className="num">{clock(song.from)}</span></span><input type="range" aria-label="Start of the song" min={0} max={Math.max(0, song.duration - 5)} step={1} value={song.from} className="accent-lamp" onChange={(e) => setSong({ ...song, from: Number(e.target.value) })} /></label>
            <label className="grid gap-1 text-[13px] text-dim"><span className="flex justify-between">Volume<span className="num">{Math.round(song.volume * 100)}%</span></span><input type="range" aria-label="Music volume" min={0} max={1} step={0.05} value={song.volume} className="accent-lamp" onChange={(e) => setSong({ ...song, volume: Number(e.target.value) })} /></label></div>
          : <label className="btn w-full cursor-pointer justify-center focus-within:outline-2 focus-within:outline-lamp"><Music className="size-4" />Attach a song<input type="file" accept="audio/*,.mp3,.m4a,.wav" className="sr-only" aria-label="Attach a song" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void pickSong(f); }} /></label>}
          <p className="mt-1.5 text-[13px] text-dim">For a paid ad, use a song you are allowed to use in ads.</p></div>
        <Field label="Opening words" hint="Shown over the first photo or clip"><input value={hook} maxLength={60} onChange={(e) => setTyped(e.target.value)} className="field" /></Field>
        <Field label="Closing words" hint="Shown at the end, above your phone number"><input value={call} maxLength={40} onChange={(e) => setEnding(e.target.value)} className="field" /></Field>
        <Choice label="Size" items={SIZES} value={size} set={setSize} />
        <Choice label="Video and caption language" items={[["en", "English"], ["ms", "Malay"]] as const} value={lang} set={setLang} />
        {choice && <Choice label="Count days to sell" items={[["ready", "From finished"], ["signed", "From signing"]] as const} value={from} set={setFrom} />}
        {sold && <label className="flex items-center gap-3 text-sm font-medium"><input type="checkbox" checked={price} onChange={(e) => setPrice(e.target.checked)} className="size-5 accent-lamp" />Show sale price</label>}
        {!sold && <p className="text-sm text-dim">This project is not sold yet, so the video does not say Sold. Change the project&apos;s status once it is.</p>}
      </fieldset>
    </div>
  );
}
