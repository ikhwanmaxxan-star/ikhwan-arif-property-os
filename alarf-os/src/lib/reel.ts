import type { Lang } from "./calc";
import { PAD, W, LAMP, INK, PAPER, WORDS, fit, font, footer, headline, tag, title, wrap, type Copy, type Ctx } from "./poster";
import { plan, type Scene } from "./reel-plan";

/** Draws a before-and-after video one frame at a time, so the preview and the finished file are the same picture. */
export const STYLES = [["blueprint", "Blueprint"], ["light", "Light"], ["panels", "Panels"]] as const;
export type Style = (typeof STYLES)[number][0];
export const HOOK: Record<Lang, string> = { en: "Wait for the after", ms: "Tunggu hasilnya" };
/** A photo ready for drawing: scaled down once, with its line drawing made when first needed. */
export type Pic = { img: HTMLCanvasElement; lines?: HTMLCanvasElement };
export type Reel = { style: Style; height: number; before: Pic[]; after: Pic[]; logo: HTMLImageElement | null; hook: string; copy: Copy };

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

function drawScene(c: Ctx, o: Reel, s: Scene, t: number, first: boolean) {
  const H = o.height, story = H > 1500, square = H < 1100, base = H - (story ? 230 : 56), top = story ? 250 : 40, w = WORDS[o.copy.lang], after = o.after[s.after];
  if (s.kind === "pair") {
    const before = o.before[s.before], a = part(t, 0, s.reveal), b = part(t, s.reveal + s.turn, s.length), u = part(t, s.reveal, s.reveal + s.turn);
    const was: Shot = (x) => fill(x, before.img, H, 0.15 + 0.35 * a, 1.04 + 0.06 * a), pan = 0.5 + 0.35 * b, zoom = 1.1 - 0.06 * b, now: Shot = (x) => fill(x, after.img, H, pan, zoom);
    if (u <= 0) was(c); else if (u >= 1) now(c); else reveal(c, o.style, H, was, now, (x) => fill(x, drawing(after), H, pan, zoom), u);
    if (u < 0.15) tag(c, w.before, 40, top, false);
    if (u >= 1) { tag(c, w.after, W - 40, top, true, true); name(c, o, base, out(part(t, s.reveal + s.turn, s.reveal + s.turn + 0.5))); }
    const hook = o.hook.trim();
    if (first && hook && t < s.reveal + 0.3) {
      const leave = 1 - part(t, s.reveal, s.reveal + 0.3), size = square ? 96 : 124, text = wrap(c, hook, W - PAD * 2, size, 60, 3, 800), end = base - 40;
      shade(c, H, end - text.lines.length * text.size - 260, leave);
      text.lines.forEach((l, i) => { const v = out(part(t, 0.1 + i * 0.15, 0.6 + i * 0.15)); c.save(); c.globalAlpha = Math.min(v, leave); c.font = font(800, text.size); c.fillStyle = i === text.lines.length - 1 ? LAMP : PAPER; c.fillText(l, PAD, end - (text.lines.length - 1 - i) * text.size * 1.08 + 60 * (1 - v)); c.restore(); });
    }
    return;
  }
  const u = part(t, 0, s.length);
  if (s.kind === "after") {
    // Slides over the shot before it.
    const enter = first ? 1 : ease(part(t, 0, 0.6));
    if (enter < 1) { fill(c, o.after[s.after - 1].img, H, 0.85, 1.04); c.fillStyle = `rgb(12 16 18 / ${0.5 * enter})`; c.fillRect(0, 0, W, H); }
    c.save(); c.translate(W * (1 - enter), 0); c.beginPath(); c.rect(0, 0, W, H); c.clip(); fill(c, after.img, H, 0.15 + 0.7 * u, 1.04); c.restore();
    if (enter < 1) { c.fillStyle = LAMP; c.fillRect(W * (1 - enter) - 10, 0, 10, H); }
    tag(c, w.after, W - 40, top, true, true); name(c, o, base, 1); return;
  }
  const rise = ease(part(t, 0, 0.8)), panel = square ? 330 : 440, y = H - (H - base + panel) * rise, q = o.copy, show = out(part(t, 0.6, 1.1));
  fill(c, after.img, H, 0.85, 1.04 + 0.05 * out(u));
  c.fillStyle = INK; c.fillRect(0, y, W, H - y + 2); c.fillStyle = LAMP; c.fillRect(0, y - 6, W * rise, 12);
  c.save(); c.globalAlpha = show;
  const ty = base - panel + (square ? 48 : 64);
  if (q.sold && q.days) {
    // The number counts up against its right edge, so nothing jumps.
    const big = square ? 190 : 250, shown = Math.max(1, Math.round(q.days * out(part(t, 0.6, 1.9))));
    c.fillStyle = LAMP; c.font = font(700, 34); c.fillText(w.soldIn, PAD, ty + 26);
    c.font = font(800, big, "condensed"); const nw = c.measureText(String(q.days)).width; c.fillText(String(shown), PAD - 6 + nw - c.measureText(String(shown)).width, ty + 48 + big * 0.7);
    c.font = font(800, big * 0.34, "condensed"); const label = w.days(q.days); c.fillText(label, PAD + nw + 12, ty + 48 + big * 0.7);
    const x = Math.max(PAD + nw + 12 + c.measureText(label).width + 60, 500); title(c, q, x, ty + 48, W - PAD - x, 52, PAPER, "#b9c2c5");
  } else {
    c.fillStyle = LAMP; const size = fit(c, headline(q), PAD, ty + (square ? 90 : 120), W - PAD * 2, square ? 120 : 160, 800, "condensed");
    title(c, q, PAD, ty + (square ? 90 : 120) + size * 0.25 + 16, W - PAD * 2, square ? 42 : 52, PAPER, "#b9c2c5");
  }
  footer(c, o.logo, q, base, PAPER); c.restore();
}

export const reelPlan = (o: Pick<Reel, "before" | "after" | "style">) => plan(o.before.length, o.after.length, o.style === "blueprint" ? 2.6 : 1.5);
export function drawReel(c: Ctx, o: Reel, time: number) {
  const { scenes, length } = reelPlan(o), t = Math.min(Math.max(time, 0), length - 0.001);
  if (c.canvas.width !== W || c.canvas.height !== o.height) { c.canvas.width = W; c.canvas.height = o.height; }
  c.textBaseline = "alphabetic"; c.textAlign = "left"; c.globalAlpha = 1;
  const i = scenes.findIndex((s) => t < s.start + s.length), s = scenes[i];
  if (s) drawScene(c, o, s, t - s.start, i === 0);
}

const FPS = 30;
/** Makes the file on this device. MP4 wherever the browser can; otherwise WebM. Null when it can make neither. */
export async function makeVideo(o: Reel, name: string, progress: (part: number) => void, stopped: () => boolean) {
  if (typeof VideoEncoder === "undefined") return null;
  const { BufferTarget, CanvasSource, Mp4OutputFormat, Output, Quality, WebMOutputFormat, getFirstEncodableVideoCodec } = await import("mediabunny");
  const size = { width: W, height: o.height }, avc = await getFirstEncodableVideoCodec(["avc"], size), codec = avc ?? (await getFirstEncodableVideoCodec(["vp9", "vp8"], size));
  if (!codec) return null;
  const board = canvas(W, o.height), c = board.getContext("2d")!, target = new BufferTarget(), output = new Output({ format: avc ? new Mp4OutputFormat({ fastStart: "in-memory" }) : new WebMOutputFormat(), target });
  const source = new CanvasSource(board, { codec, quality: new Quality({ bitrate: 9e6 }) }), frames = Math.round(reelPlan(o).length * FPS);
  output.addVideoTrack(source, { frameRate: FPS });
  await output.start();
  for (let i = 0; i < frames; i++) {
    if (stopped()) { await output.cancel(); return undefined; }
    drawReel(c, o, i / FPS);
    await source.add(i / FPS, 1 / FPS);
    if (i % 5 === 0) { progress(i / frames); await new Promise((r) => setTimeout(r)); }
  }
  await output.finalize();
  return new File([target.buffer!], `${name}.${avc ? "mp4" : "webm"}`, { type: avc ? "video/mp4" : "video/webm" });
}
