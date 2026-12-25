import type { Lang } from "./calc";

/** Draws the ready-made posters on a canvas. Everything is sized for a 1080 px wide post. */
export const DESIGNS = [["split", "Split"], ["band", "Band"], ["full", "Full"]] as const;
export const SIZES = [["post", "Post 4:5", 1350], ["square", "Square", 1080], ["story", "Story 9:16", 1920]] as const;
export type Design = (typeof DESIGNS)[number][0];
export type Size = (typeof SIZES)[number][0];
export type Side = "before" | "after";
export type Focus = Record<Side, { x: number; y: number }>;
export type Copy = { sold: boolean; forSale: boolean; days: number | null; name: string; area: string | null; price: string | null; company: string; contact: string; lang: Lang };
type Img = HTMLImageElement | null;
type Box = { x: number; y: number; w: number; h: number };
export type Layout = Record<Side, Box> & { hit: (x: number, y: number) => Side };

export const W = 1080, PAD = 60, INK = "#14181a", PAPER = "#f4f1ea", LAMP = "#ffb938", DARK = "#251800";
const FAMILY = '"Archivo Variable", sans-serif';
type Stretch = "condensed" | "normal" | "expanded";
export const font = (weight: number, size: number, stretch: Stretch = "normal") => `${stretch === "normal" ? "" : `${stretch} `}${weight} ${size}px ${FAMILY}`;
/** Canvas text does not wait for web fonts, so they are loaded first. */
export const loadFonts = () => Promise.all(["condensed 800", "800", "600", "500", "expanded 900"].map((f) => document.fonts.load(`${f} 40px ${FAMILY}`)));

export type Ctx = CanvasRenderingContext2D;
function photo(c: Ctx, img: Img, b: Box, f: { x: number; y: number }, label: string) {
  if (!img) {
    c.fillStyle = "#3a4346"; c.fillRect(b.x, b.y, b.w, b.h);
    c.fillStyle = "#c9d0d2"; c.font = font(600, 34); c.textAlign = "center"; c.fillText(label, b.x + b.w / 2, b.y + b.h / 2, b.w - 40); c.textAlign = "left";
    return;
  }
  const k = Math.max(b.w / img.naturalWidth, b.h / img.naturalHeight), w = img.naturalWidth * k, h = img.naturalHeight * k;
  c.save(); c.beginPath(); c.rect(b.x, b.y, b.w, b.h); c.clip();
  c.drawImage(img, b.x - (w - b.w) * f.x, b.y - (h - b.h) * f.y, w, h);
  c.restore();
}

/** Draws one line as large as fits in the width, up to `max`. Returns the size used; y is the baseline. */
export function fit(c: Ctx, text: string, x: number, y: number, w: number, max: number, weight: number, stretch: Stretch) {
  c.font = font(weight, 100, stretch);
  const size = Math.min(max, (w / c.measureText(text).width) * 100);
  c.font = font(weight, size, stretch); c.fillText(text, x, y);
  return size;
}
export function wrap(c: Ctx, text: string, w: number, max: number, min: number, count: number, weight: number) {
  for (let size = max; ; size -= 2) {
    c.font = font(weight, size);
    const lines: string[] = [];
    for (const word of text.split(/\s+/)) { const last = lines.at(-1); if (last !== undefined && c.measureText(`${last} ${word}`).width <= w) lines[lines.length - 1] = `${last} ${word}`; else lines.push(word); }
    const fits = lines.length <= count && lines.every((l) => c.measureText(l).width <= w);
    if (fits || size <= min) {
      const out = lines.slice(0, count).map((l, i) => {
        let t = l, cut = i === count - 1 && lines.length > count;
        while (t && c.measureText(cut ? `${t}…` : t).width > w) { t = t.slice(0, -1); cut = true; }
        return cut ? `${t}…` : t;
      });
      return { lines: out, size };
    }
  }
}
export function tag(c: Ctx, text: string, x: number, y: number, lit: boolean, right = false) {
  c.font = font(700, 30); const w = c.measureText(text).width + 40, left = right ? x - w : x;
  c.fillStyle = lit ? LAMP : INK; c.beginPath(); c.roundRect(left, y, w, 56, 12); c.fill();
  c.fillStyle = lit ? DARK : PAPER; c.fillText(text, left + 20, y + 39);
}
const lightened = new WeakMap<HTMLImageElement, HTMLCanvasElement>();
/** The logo for a dark background: its dark parts turn white and its colours stay. A logo with its own solid background is left alone. */
function forDark(logo: HTMLImageElement) {
  let out = lightened.get(logo); if (out) return out;
  out = document.createElement("canvas"); out.width = logo.naturalWidth; out.height = logo.naturalHeight;
  const c = out.getContext("2d")!; c.drawImage(logo, 0, 0);
  const d = c.getImageData(0, 0, out.width, out.height), p = d.data;
  if (p[3] < 20) { for (let i = 0; i < p.length; i += 4) if (Math.max(p[i], p[i + 1], p[i + 2]) < 150) p[i] = p[i + 1] = p[i + 2] = 255; c.putImageData(d, 0, 0); }
  lightened.set(logo, out); return out;
}
/** Company on the left, how to reach it on the right. */
export function footer(c: Ctx, logo: Img, t: Copy, y: number, color: string) {
  let x = PAD, room = W - PAD * 2;
  if (logo) { const k = Math.min(200 / logo.naturalWidth, 88 / logo.naturalHeight), w = logo.naturalWidth * k, h = logo.naturalHeight * k; c.drawImage(color === PAPER ? forDark(logo) : logo, x, y - 12 - h / 2, w, h); x += w + 20; room -= w + 20; }
  c.fillStyle = color;
  c.font = font(600, 30); const cw = t.contact ? Math.min(c.measureText(t.contact).width, room * 0.52) : 0;
  c.font = font(700, 34); c.fillText(t.company, x, y, room - cw - 30);
  if (cw) { c.font = font(600, 30); c.textAlign = "right"; c.fillText(t.contact, W - PAD, y, cw); c.textAlign = "left"; }
}
export const WORDS = {
  en: { before: "Before", after: "After", pickBefore: "Choose a before photo", pickAfter: "Choose an after photo", forSale: "FOR SALE", both: "BEFORE & AFTER", sold: "SOLD", soldIn: "Sold in", days: (n: number) => (n === 1 ? "DAY" : "DAYS"), sameDay: "SOLD THE SAME DAY", inDays: (n: number) => `SOLD IN ${n} ${n === 1 ? "DAY" : "DAYS"}`, line: (n: number) => (n === 0 ? "on the same day" : `in ${n} ${n === 1 ? "day" : "days"}`) },
  ms: { before: "Sebelum", after: "Selepas", pickBefore: "Pilih gambar sebelum", pickAfter: "Pilih gambar selepas", forSale: "UNTUK DIJUAL", both: "SEBELUM & SELEPAS", sold: "TERJUAL", soldIn: "Terjual dalam", days: () => "HARI", sameDay: "TERJUAL HARI YANG SAMA", inDays: (n: number) => `TERJUAL DALAM ${n} HARI`, line: (n: number) => (n === 0 ? "pada hari yang sama" : `dalam ${n} hari`) },
};
export const headline = (t: Copy) => { const w = WORDS[t.lang]; return !t.sold ? (t.forSale ? w.forSale : w.both) : t.days === null ? w.sold : t.days === 0 ? w.sameDay : w.inDays(t.days); };
const place = (t: Copy) => [t.area && !t.name.toLowerCase().includes(t.area.toLowerCase()) && t.area, t.price].filter(Boolean).join("  ·  ");
export function title(c: Ctx, t: Copy, x: number, y: number, w: number, max: number, color: string, soft: string, lines = 2) {
  const n = wrap(c, t.name, w, max, Math.round(max * 0.62), lines, 700); c.fillStyle = color;
  n.lines.forEach((l, i) => c.fillText(l, x, y + n.size * 0.8 + i * n.size * 1.12));
  const end = y + n.size * 0.8 + (n.lines.length - 1) * n.size * 1.12;
  if (place(t)) { c.fillStyle = soft; c.font = font(500, 34); c.fillText(place(t), x, end + 54, w); }
}

export function drawPoster(c: Ctx, o: { design: Design; size: Size; before: Img; after: Img; logo: Img; focus: Focus; copy: Copy }): Layout {
  const H = SIZES.find((s) => s[0] === o.size)![2], t = o.copy, story = o.size === "story", square = o.size === "square", w = WORDS[t.lang];
  // Instagram and TikTok cover the bottom of a story with their own buttons, so nothing important goes there.
  const base = H - (story ? 230 : 56);
  c.canvas.width = W; c.canvas.height = H; c.textBaseline = "alphabetic"; c.textAlign = "left";

  if (o.design === "split") {
    const h = base - (square ? 330 : 440), top = W * 0.6, bot = W * 0.4;
    const before = { x: 0, y: 0, w: top, h }, after = { x: bot, y: 0, w: W - bot, h };
    c.fillStyle = INK; c.fillRect(0, 0, W, H);
    photo(c, o.after, after, o.focus.after, w.pickAfter);
    c.save(); c.beginPath(); c.moveTo(0, 0); c.lineTo(top, 0); c.lineTo(bot, h); c.lineTo(0, h); c.closePath(); c.clip(); photo(c, o.before, before, o.focus.before, w.pickBefore); c.restore();
    c.strokeStyle = LAMP; c.lineWidth = 12; c.beginPath(); c.moveTo(top + 6, -20); c.lineTo(bot - 6, h + 20); c.stroke();
    c.fillStyle = INK; c.fillRect(0, h, W, H - h);
    const ty = story ? 250 : 40; tag(c, w.before, 40, ty, false); tag(c, w.after, W - 40, ty, true, true);
    const y = h + (square ? 48 : 64);
    if (t.sold && t.days) {
      const big = square ? 190 : 250; c.fillStyle = LAMP;
      c.font = font(700, 34); c.fillText(w.soldIn, PAD, y + 26);
      c.font = font(800, big, "condensed"); const n = String(t.days), nw = c.measureText(n).width; c.fillText(n, PAD - 6, y + 48 + big * 0.7);
      c.font = font(800, big * 0.34, "condensed"); c.fillText(w.days(t.days), PAD + nw + 12, y + 48 + big * 0.7);
      const x = Math.max(PAD + nw + 12 + c.measureText(w.days(t.days)).width + 60, 500);
      title(c, t, x, y + 48, W - PAD - x, 52, PAPER, "#b9c2c5");
    } else {
      c.fillStyle = LAMP; const s = fit(c, headline(t), PAD, y + (square ? 90 : 120), W - PAD * 2, square ? 120 : 160, 800, "condensed");
      title(c, t, PAD, y + (square ? 90 : 120) + s * 0.25 + 16, W - PAD * 2, square ? 42 : 52, PAPER, "#b9c2c5");
    }
    footer(c, o.logo, t, base, PAPER);
    return { before, after, hit: (x, py) => (x < top + ((bot - top) * Math.min(py, h)) / h ? "before" : "after") };
  }

  if (o.design === "band") {
    const foot = square ? 250 : 280, band = square ? 150 : 180, room = base + 56 - foot - band, bh = Math.round(room * 0.43);
    const before = { x: 0, y: 0, w: W, h: bh }, after = { x: 0, y: bh + band, w: W, h: room - bh };
    c.fillStyle = PAPER; c.fillRect(0, 0, W, H);
    photo(c, o.before, before, o.focus.before, w.pickBefore); photo(c, o.after, after, o.focus.after, w.pickAfter);
    c.fillStyle = LAMP; c.fillRect(0, bh, W, band);
    c.fillStyle = DARK; c.font = font(900, 100, "expanded");
    const s = Math.min(band * 0.72, ((W - PAD * 2) / c.measureText(headline(t)).width) * 100);
    c.font = font(900, s, "expanded"); c.textAlign = "center"; c.fillText(headline(t), W / 2, bh + band / 2 + s * 0.35); c.textAlign = "left";
    tag(c, w.before, 40, story ? 250 : 40, false); tag(c, w.after, 40, after.y + after.h - 96, true);
    title(c, t, PAD, after.y + after.h + (square ? 24 : 34), W - PAD * 2, square ? 42 : 50, INK, "#4d585b", square ? 1 : 2);
    footer(c, o.logo, t, base, INK);
    return { before, after, hit: (_x, y) => (y < bh + band / 2 ? "before" : "after") };
  }

  const after = { x: 0, y: 0, w: W, h: H }, iw = square ? 380 : 440, ih = Math.round(iw * 1.12), iy = story ? 250 : 48;
  const before = { x: 48, y: iy, w: iw, h: ih };
  photo(c, o.after, after, o.focus.after, w.pickAfter);
  const from = H * (story ? 0.45 : 0.4), g = c.createLinearGradient(0, from, 0, H); g.addColorStop(0, "rgb(12 16 18 / 0)"); g.addColorStop(0.45, "rgb(12 16 18 / 0.78)"); g.addColorStop(1, "rgb(12 16 18 / 0.96)");
  c.fillStyle = g; c.fillRect(0, from, W, H - from);
  c.fillStyle = PAPER; c.fillRect(before.x - 12, iy - 12, iw + 24, ih + 24);
  photo(c, o.before, before, o.focus.before, w.pickBefore); tag(c, w.before, before.x + 16, iy + ih - 72, false); tag(c, w.after, W - 48, iy, true, true);
  const dayLine = t.sold && t.days !== null ? w.line(t.days) : null;
  const ny = base - 230; // the name block
  c.fillStyle = LAMP;
  if (dayLine) fit(c, dayLine, PAD, ny - 34, W - PAD * 2, square ? 84 : 104, 700, "normal");
  c.fillStyle = PAPER; fit(c, t.sold ? w.sold : headline(t), PAD - 6, ny - (dayLine ? (square ? 130 : 160) : 40), W - PAD * 2, square ? 190 : 290, 900, "condensed");
  title(c, t, PAD, ny, W - PAD * 2, 46, PAPER, "#d5dbdc");
  footer(c, o.logo, t, base, PAPER);
  return { before, after, hit: (x, y) => (x > before.x && x < before.x + iw && y > iy && y < iy + ih ? "before" : "after") };
}
