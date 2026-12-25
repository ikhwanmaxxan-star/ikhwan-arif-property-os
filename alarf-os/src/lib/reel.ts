import type { Lang } from "./calc";
import { PAD, W, LAMP, INK, PAPER, DARK, WORDS, fit, font, footer, headline, tag, title, wrap, type Copy, type Ctx } from "./poster";
import { plan, type Scene, type Shot as Step } from "./reel-plan";

/** Draws a video of clips and before-and-after photos one frame at a time, so the preview and the finished file are the same picture. */
export const STYLES = [["blueprint", "Blueprint"], ["light", "Light"], ["panels", "Panels"]] as const;
export type Style = (typeof STYLES)[number][0];
export const HOOK: Record<Lang, string> = { en: "Wait for the after", ms: "Tunggu hasilnya" };
/** A photo ready for drawing: scaled down once, with its line drawing made when first needed. */
export type Pic = { img: HTMLCanvasElement; lines?: HTMLCanvasElement };
export const CALL: Record<Lang, string> = { en: "WhatsApp us today", ms: "WhatsApp kami hari ini" };
/** A part of one of the user's own videos: from is where it starts in the file. A whole clip is shown uncropped. */
export type Clip = { file: File; width: number; height: number; from: number; sound: boolean; whole: boolean };
/** texts has one line for each step, in the same order. */
export type Reel = { style: Style; height: number; before: Pic[]; after: Pic[]; clips: Clip[]; steps: Step[]; texts: string[]; music: { file: File; from: number; volume: number } | null; logo: HTMLImageElement | null; hook: string; call: string; copy: Copy };
/** The picture a clip shows now, or null while it is not ready. */
export type Frames = (clip: number) => CanvasImageSource | null;

const canvas = (w: number, h: number) => { const c = document.createElement("canvas"); c.width = Math.round(w); c.height = Math.round(h); return c; };
export function toPic(image: HTMLImageElement): Pic {
  const k = Math.min(1, 2000 / Math.max(image.naturalWidth, image.naturalHeight)), img = canvas(image.naturalWidth * k, image.naturalHeight * k);
  img.getContext("2d")!.drawImage(image, 0, 0, img.width, img.height);
  return { img };
}
/** The outlines of a photo as light lines on nothing, like an architect's drawing. */
function drawing(p: Pic) {
  if (p.lines) return p.lines;
  const k = 1000 / Math.max(p.img.width, p.img.height), out = canvas(p.img.width * k, p.img.height * k), c = out.getContext("2d", { willReadFrequently: true })!, w = out.width, h = out.height;
  c.imageSmoothingQuality = "high"; c.drawImage(p.img, 0, 0, w, h);
  const d = c.getImageData(0, 0, w, h);
  let g = new Float32Array(w * h);
  for (let i = 0; i < g.length; i++) g[i] = d.data[i * 4] * 0.3 + d.data[i * 4 + 1] * 0.59 + d.data[i * 4 + 2] * 0.11;
  // Softened twice, so the grain of a phone photo does not turn into lines.
  for (let n = 0; n < 2; n++) for (const step of [1, w]) { const b = g.slice(); for (let i = step; i < g.length - step; i++) b[i] = (g[i - step] + 2 * g[i] + g[i + step]) / 4; g = b; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; let m = 0;
    if (x && y && x < w - 1 && y < h - 1) {
      const gx = g[i - w + 1] + 2 * g[i + 1] + g[i + w + 1] - g[i - w - 1] - 2 * g[i - 1] - g[i + w - 1], gy = g[i + w - 1] + 2 * g[i + w] + g[i + w + 1] - g[i - w - 1] - 2 * g[i - w] - g[i - w + 1];
      m = Math.min(255, Math.max(0, Math.hypot(gx, gy) - 26) * 3);
    }
    d.data.set([255, 214, 140, m], i * 4);
  }
  c.putImageData(d, 0, 0);
  return (p.lines = out);
}

const part = (t: number, from: number, to: number) => Math.min(1, Math.max(0, (t - from) / (to - from)));
const ease = (u: number) => (u < 0.5 ? 4 * u ** 3 : 1 - (2 - 2 * u) ** 3 / 2);
const out = (u: number) => 1 - (1 - u) ** 3;

/** Fills the frame. A wide photo is panned from left to right, so a tall video still shows the whole room. */
function fill(c: Ctx, img: HTMLCanvasElement, H: number, pan: number, zoom: number) {
  const k = Math.max(W / img.width, H / img.height) * zoom, w = img.width * k, h = img.height * k;
  c.drawImage(img, (W - w) * pan, (H - h) / 2, w, h);
}
function shade(c: Ctx, H: number, from: number, alpha: number) {
  const g = c.createLinearGradient(0, from, 0, H); g.addColorStop(0, "rgb(12 16 18 / 0)"); g.addColorStop(0.55, `rgb(12 16 18 / ${0.8 * alpha})`); g.addColorStop(1, `rgb(12 16 18 / ${0.92 * alpha})`);
  c.fillStyle = g; c.fillRect(0, from, W, H - from);
}

type Shot = (c: Ctx) => void;
/** u runs from 0, all before, to 1, all after. */
function reveal(c: Ctx, style: Style, H: number, before: Shot, after: Shot, lines: Shot, u: number) {
  if (style === "light") {
    const slant = H * 0.16, x = -slant - 60 + (W + slant * 2 + 120) * ease(u);
    before(c);
    c.save(); c.beginPath(); c.moveTo(0, 0); c.lineTo(x + slant, 0); c.lineTo(x - slant, H); c.lineTo(0, H); c.closePath(); c.clip(); after(c); c.restore();
    c.save(); c.lineCap = "round";
    for (const [width, alpha] of [[150, 0.08], [80, 0.14], [34, 0.3], [10, 1]]) { c.globalAlpha = alpha; c.strokeStyle = LAMP; c.lineWidth = width; c.beginPath(); c.moveTo(x + slant, -20); c.lineTo(x - slant, H + 20); c.stroke(); }
    c.restore(); return;
  }
  if (style === "panels") {
    const n = 7, w = W / n;
    c.fillStyle = INK; c.fillRect(0, 0, W, H);
    for (let i = 0; i < n; i++) {
      const v = ease(part(u, (i / n) * 0.5, (i / n) * 0.5 + 0.5)), turn = Math.abs(Math.cos(Math.PI * v)), x = i * w;
      if (turn < 0.01) continue;
      c.save(); c.translate(x + w / 2, 0); c.scale(turn, 1); c.translate(-x - w / 2, 0);
      c.beginPath(); c.rect(x - 0.5, 0, w + 1, H); c.clip(); (v < 0.5 ? before : after)(c);
      c.fillStyle = `rgb(12 16 18 / ${0.75 * (1 - turn)})`; c.fillRect(x - 1, 0, w + 2, H);
      if (turn < 0.98) { c.fillStyle = LAMP; c.fillRect(v < 0.5 ? x : x + w - 6, 0, 6, H); }
      c.restore();
    }
    return;
  }
  const draw = ease(part(u, 0, 0.5)), build = ease(part(u, 0.5, 1));
  before(c);
  c.save(); c.beginPath(); c.rect(0, 0, W * draw, H); c.clip();
  c.fillStyle = "#101a1e"; c.fillRect(0, 0, W, H);
  c.strokeStyle = "rgb(255 214 140 / 0.09)"; c.lineWidth = 2; c.beginPath();
  for (let x = 0; x <= W; x += 90) { c.moveTo(x, 0); c.lineTo(x, H); }
  for (let y = 0; y <= H; y += 90) { c.moveTo(0, y); c.lineTo(W, y); }
  c.stroke(); lines(c); c.restore();
  if (draw > 0 && draw < 1) { c.fillStyle = LAMP; c.fillRect(W * draw - 5, 0, 10, H); }
  if (build > 0) {
    const y = H * (1 - build);
    c.save(); c.beginPath(); c.rect(0, y, W, H - y); c.clip(); after(c); c.restore();
    if (build < 1) { const g = c.createLinearGradient(0, y - 120, 0, y); g.addColorStop(0, "rgb(255 185 56 / 0)"); g.addColorStop(1, "rgb(255 185 56 / 0.45)"); c.fillStyle = g; c.fillRect(0, y - 120, W, 120); c.fillStyle = LAMP; c.fillRect(0, y - 5, W, 10); }
  }
}

function name(c: Ctx, o: Reel, base: number, u: number) {
  if (u <= 0) return;
  shade(c, o.height, base - 420, u);
  c.save(); c.globalAlpha = u; title(c, o.copy, PAD, base - 150 + 40 * (1 - u), W - PAD * 2, 64, PAPER, "#d5dbdc"); c.restore();
}
/** Large words at the bottom, line by line; the last line is lit. leave fades them out. */
function words(c: Ctx, o: Reel, text: string, base: number, max: number, t: number, leave: number) {
  const { lines, size } = wrap(c, text, W - PAD * 2, max, 56, 3, 800), end = base - 40;
  shade(c, o.height, end - lines.length * size - 260, leave * out(part(t, 0, 0.4)));
  lines.forEach((l, i) => { const v = out(part(t, 0.1 + i * 0.15, 0.6 + i * 0.15)); c.save(); c.globalAlpha = Math.min(v, leave); c.font = font(800, size); c.fillStyle = i === lines.length - 1 ? LAMP : PAPER; c.fillText(l, PAD, end - (lines.length - 1 - i) * size * 1.08 + 60 * (1 - v)); c.restore(); });
}
const tiny = () => (small ??= canvas(27, 48)); let small: HTMLCanvasElement | null = null;
function drawClip(c: Ctx, o: Reel, index: number, frames: Frames) {
  const H = o.height, k = o.clips[index], img = frames(index);
  c.fillStyle = INK; c.fillRect(0, 0, W, H);
  if (!img) return;
  const put = (to: Ctx, w: number, h: number, scale: number) => to.drawImage(img, (w - k.width * scale) / 2, (h - k.height * scale) / 2, k.width * scale, k.height * scale);
  if (!k.whole) return put(c, W, H, Math.max(W / k.width, H / k.height));
  // Behind a whole clip, the same picture shrunk to almost nothing and stretched back, which blurs it in every browser.
  const b = tiny(), bc = b.getContext("2d")!; put(bc, b.width, b.height, Math.max(b.width / k.width, b.height / k.height));
  c.imageSmoothingQuality = "high"; c.drawImage(b, 0, 0, W, H); c.fillStyle = "rgb(12 16 18 / 0.5)"; c.fillRect(0, 0, W, H);
  put(c, W, H, Math.min(W / k.width, H / k.height));
}
/** The last picture of a step, for the one that comes after it. */
const still = (c: Ctx, o: Reel, s: Step, frames: Frames, zoom = 1.04) => (s.kind === "clip" ? drawClip(c, o, s.clip, frames) : fill(c, o.after[s.after].img, o.height, 0.85, zoom));

function drawScene(c: Ctx, o: Reel, s: Scene, t: number, index: number, frames: Frames) {
  const H = o.height, story = H > 1500, square = H < 1100, base = H - (story ? 360 : 56), top = story ? 250 : 40, w = WORDS[o.copy.lang], big = square ? 96 : 124, text = (o.texts[index] ?? "").trim(), hook = index ? "" : o.hook.trim();
  const enter = index && s.kind !== "end" ? ease(part(t, 0, 0.5)) : 1;
  if (enter < 1) {
    // Slides over the shot before it.
    still(c, o, o.steps[index - 1], frames); c.fillStyle = `rgb(12 16 18 / ${0.5 * enter})`; c.fillRect(0, 0, W, H);
    c.save(); c.translate(W * (1 - enter), 0); c.beginPath(); c.rect(0, 0, W, H); c.clip();
  }
  const caption = (from: number, leave = 1) => { if (text) words(c, o, text, base, big * 0.7, t - from, leave); };
  if (s.kind === "pair") {
    const before = o.before[s.before], after = o.after[s.after], done = s.reveal + s.turn, a = part(t, 0, s.reveal), b = part(t, done, s.length), u = part(t, s.reveal, done);
    const was: Shot = (x) => fill(x, before.img, H, 0.15 + 0.35 * a, 1.04 + 0.06 * a), pan = 0.5 + 0.35 * b, zoom = 1.1 - 0.06 * b, now: Shot = (x) => fill(x, after.img, H, pan, zoom);
    if (u <= 0) was(c); else if (u >= 1) now(c); else reveal(c, o.style, H, was, now, (x) => fill(x, drawing(after), H, pan, zoom), u);
    if (u < 0.15) tag(c, w.before, 40, top, false);
    if (u >= 1) { tag(c, w.after, W - 40, top, true, true); if (text) caption(done); else name(c, o, base, out(part(t, done, done + 0.5))); }
    if (hook && t < s.reveal + 0.3) words(c, o, hook, base, big, t, 1 - part(t, s.reveal, s.reveal + 0.3));
  } else if (s.kind === "after") {
    fill(c, o.after[s.after].img, H, 0.15 + 0.7 * part(t, 0, s.length), 1.04); tag(c, w.after, W - 40, top, true, true);
    if (hook) words(c, o, hook, base, big, t, 1); else if (text) caption(0.2); else name(c, o, base, 1);
  } else if (s.kind === "clip") {
    drawClip(c, o, s.clip, frames);
    // Opening words come first; the clip's own words follow when there is time for both.
    const until = hook ? (text && s.length >= 4 ? s.length / 2 : s.length) : 0;
    if (hook && t < until) words(c, o, hook, base, big, t, until < s.length ? 1 - part(t, until - 0.3, until) : 1); else caption(until || 0.2);
  }
  if (enter < 1) { c.restore(); c.fillStyle = LAMP; c.fillRect(W * (1 - enter) - 10, 0, 10, H); }
  if (s.kind !== "end") return;
  const u = part(t, 0, s.length);
  const rise = ease(part(t, 0, 0.8)), panel = square ? 330 : 440, y = H - (H - base + panel) * rise, q = o.copy, show = out(part(t, 0.6, 1.1));
  still(c, o, s.last, frames, 1.04 + 0.05 * out(u));
  c.fillStyle = INK; c.fillRect(0, y, W, H - y + 2); c.fillStyle = LAMP; c.fillRect(0, y - 6, W * rise, 12);
  c.save(); c.globalAlpha = show;
  const ty = base - panel + (square ? 48 : 64);
  if (q.sold && q.days) {
    // The number counts up against its right edge, so nothing jumps.
    const num = square ? 190 : 250, shown = Math.max(1, Math.round(q.days * out(part(t, 0.6, 1.9))));
    c.fillStyle = LAMP; c.font = font(700, 34); c.fillText(w.soldIn, PAD, ty + 26);
    c.font = font(800, num, "condensed"); const nw = c.measureText(String(q.days)).width; c.fillText(String(shown), PAD - 6 + nw - c.measureText(String(shown)).width, ty + 48 + num * 0.7);
    c.font = font(800, num * 0.34, "condensed"); const label = w.days(q.days); c.fillText(label, PAD + nw + 12, ty + 48 + num * 0.7);
    const x = Math.max(PAD + nw + 12 + c.measureText(label).width + 60, 500); title(c, q, x, ty + 48, W - PAD - x, 52, PAPER, "#b9c2c5");
  } else {
    c.fillStyle = LAMP; const size = fit(c, headline(q), PAD, ty + (square ? 90 : 120), W - PAD * 2, square ? 120 : 160, 800, "condensed");
    title(c, q, PAD, ty + (square ? 90 : 120) + size * 0.25 + 16, W - PAD * 2, square ? 42 : 52, PAPER, "#b9c2c5");
  }
  footer(c, o.logo, q, base, PAPER); c.restore();
  const call = o.call.trim(), pop = out(part(t, 1.2, 1.7));
  if (call && pop > 0) {
    c.save(); c.globalAlpha = pop; let size = 50; c.font = font(800, size); while (size > 28 && c.measureText(call).width > W - PAD * 2 - 80) c.font = font(800, --size);
    const wide = c.measureText(call).width + 80, y0 = y - 150 + 40 * (1 - pop); c.fillStyle = LAMP; c.beginPath(); c.roundRect(PAD, y0, wide, 104, 52); c.fill(); c.fillStyle = DARK; c.fillText(call, PAD + 40, y0 + 52 + size * 0.36); c.restore();
  }
}

export const reelPlan = (o: Pick<Reel, "steps" | "style">) => plan(o.steps, o.style === "blueprint" ? 2.6 : 1.5);
/** Which clip is on screen, or held behind the closing card, and where in its file. */
export function clipAt(o: Reel, scenes: Scene[], time: number) {
  const s = scenes.find((x) => time < x.start + x.length);
  if (s?.kind === "clip") return { clip: s.clip, at: o.clips[s.clip].from + time - s.start, moving: true };
  return s?.kind === "end" && s.last.kind === "clip" ? { clip: s.last.clip, at: o.clips[s.last.clip].from + s.last.length, moving: false } : null;
}
export function drawReel(c: Ctx, o: Reel, time: number, frames: Frames) {
  const { scenes, length } = reelPlan(o), t = Math.min(Math.max(time, 0), length - 0.001);
  if (c.canvas.width !== W || c.canvas.height !== o.height) { c.canvas.width = W; c.canvas.height = o.height; }
  c.textBaseline = "alphabetic"; c.textAlign = "left"; c.globalAlpha = 1;
  const i = scenes.findIndex((s) => t < s.start + s.length), s = scenes[i];
  if (s) drawScene(c, o, s, t - s.start, i, frames);
}

/** What the maker needs to know about a clip. Null when this browser cannot read it. */
export async function readClip(file: File) {
  const { ALL_FORMATS, BlobSource, CanvasSink, Input } = await import("mediabunny"), input = new Input({ formats: ALL_FORMATS, source: new BlobSource(file) });
  try {
    const track = await input.getPrimaryVideoTrack(); if (!track || !(await track.canDecode())) return null;
    const sound = await input.getPrimaryAudioTrack(), width = await track.getDisplayWidth(), height = await track.getDisplayHeight(), duration = await track.computeDuration();
    const first = await new CanvasSink(track, { width: 160, height: 160, fit: "cover" }).getCanvas(Math.min(0.5, duration / 2)); if (!first) return null;
    const thumb = canvas(160, 160); thumb.getContext("2d")!.drawImage(first.canvas, 0, 0);
    return { width, height, duration, thumb: thumb.toDataURL("image/jpeg", 0.8), hasSound: Boolean(sound && (await sound.canDecode())) };
  } catch (e) { console.warn(e); return null; } finally { input.dispose(); }
}

const FPS = 30;
/** Makes the file on this device. MP4 wherever the browser can; otherwise WebM. Null when it can make neither. */
export async function makeVideo(o: Reel, name: string, progress: (part: number) => void, stopped: () => boolean) {
  if (typeof VideoEncoder === "undefined") return null;
  const m = await import("mediabunny"), size = { width: W, height: o.height }, avc = await m.getFirstEncodableVideoCodec(["avc"], size), codec = avc ?? (await m.getFirstEncodableVideoCodec(["vp9", "vp8"], size));
  if (!codec) return null;
  const { mixSound } = await import("./reel-sound"), sound = await mixSound(o), audio = avc ? "aac" : "opus", voice = { numberOfChannels: 2, sampleRate: 48_000, bitrate: 160_000 };
  // Some browsers cannot write AAC, the sound every app accepts, so the encoder is brought along.
  if (sound && avc && !(await m.canEncodeAudio("aac", voice))) (await import("@mediabunny/aac-encoder")).registerAacEncoder();
  const { scenes, length } = reelPlan(o), board = canvas(W, o.height), c = board.getContext("2d")!, target = new m.BufferTarget(), output = new m.Output({ format: avc ? new m.Mp4OutputFormat({ fastStart: "in-memory" }) : new m.WebMOutputFormat(), target });
  // Long videos are pressed a little harder, so every one can be saved to the project.
  const source = new m.CanvasSource(board, { codec, quality: new m.Quality({ bitrate: Math.min(9e6, 340e6 / length) }) }), frames = Math.round(length * FPS), track = sound && new m.AudioBufferSource({ codec: audio, quality: new m.Quality({ bitrate: voice.bitrate }) });
  output.addVideoTrack(source, { frameRate: FPS }); if (track) output.addAudioTrack(track);
  const inputs: { dispose(): void }[] = [], held = new Map<number, HTMLCanvasElement>(); let next: { clip: number; pictures: AsyncGenerator<{ canvas: HTMLCanvasElement | OffscreenCanvas } | null, void, unknown> } | null = null;
  const open = async (clip: number, from: number, count: number) => {
    const k = o.clips[clip], input = new m.Input({ formats: m.ALL_FORMATS, source: new m.BlobSource(k.file) }); inputs.push(input);
    const scale = Math.min(1, 1920 / Math.max(k.width, k.height)), view = canvas(k.width * scale, k.height * scale); held.set(clip, view);
    return { clip, pictures: new m.CanvasSink((await input.getPrimaryVideoTrack())!, { width: view.width, height: view.height, fit: "fill", poolSize: 2 }).canvasesAtTimestamps(Array.from({ length: count }, (_, i) => from + i / FPS)) };
  };
  try {
    await output.start();
    for (let i = 0; i < frames; i++) {
      if (stopped()) { await output.cancel(); return undefined; }
      const time = i / FPS, on = clipAt(o, scenes, time);
      if (on?.moving) {
        if (next?.clip !== on.clip) { await next?.pictures.return(); const s = scenes.find((x) => x.kind === "clip" && x.clip === on.clip)!; next = await open(on.clip, on.at, Math.ceil(s.length * FPS) + 1); }
        const picture = (await next.pictures.next()).value, view = held.get(on.clip)!;
        if (picture) view.getContext("2d")!.drawImage(picture.canvas, 0, 0, view.width, view.height);
      }
      drawReel(c, o, time, (n) => held.get(n) ?? null);
      if (sound && track && i % FPS === 0) {
        const from = (i / FPS) * sound.sampleRate, count = Math.min(sound.sampleRate, sound.length - from), piece = new AudioBuffer({ numberOfChannels: 2, length: count, sampleRate: sound.sampleRate });
        for (const n of [0, 1]) piece.copyToChannel(sound.getChannelData(n).subarray(from, from + count), n);
        await track.add(piece);
      }
      await source.add(time, 1 / FPS);
      if (i % 5 === 0) { progress(i / frames); await new Promise((r) => setTimeout(r)); }
    }
    await output.finalize();
  } finally { await next?.pictures.return(); for (const x of inputs) x.dispose(); }
  return new File([target.buffer!], `${name}.${avc ? "mp4" : "webm"}`, { type: avc ? "video/mp4" : "video/webm" });
}
