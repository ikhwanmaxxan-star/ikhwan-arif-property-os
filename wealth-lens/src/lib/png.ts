import { init } from "echarts/core";
import type { EChart } from "@/components/chart";
import { FONT, TOKENS } from "@/components/chart";
import { DEMO_NOTE, SHORT_RISK } from "./copy";
import type { Lang, Theme } from "./store";

export async function saveBlob(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
export function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const out: string[] = []; let line = "";
  for (const w of text.split(" ")) { const n = line ? `${line} ${w}` : w; if (ctx.measureText(n).width > width && line) { out.push(line); line = w; } else line = n; }
  return line ? [...out, line] : out;
}
export function watermark(ctx: CanvasRenderingContext2D, w: number, h: number, size: number) {
  ctx.save(); ctx.translate(w / 2, h / 2); ctx.rotate(-Math.PI / 8); ctx.globalAlpha = 0.13; ctx.fillStyle = "#b98a2f"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.font = `800 ${size}px ${FONT}`; ctx.fillText("DEMO", 0, 0); ctx.restore();
}
/** The picture carries its title, legend, period, risk note and demo mark, so it stays honest once shared. */
export async function exportPng(chart: EChart, o: { title: string; sub: string; items: { name: string; color: string; dashed?: boolean }[]; theme: Theme; lang: Lang; demo: boolean }) {
  const t = TOKENS[o.theme], k = 2, img = new Image();
  // Drawn again off screen without animation, so a chart that is still moving is never captured halfway.
  const el = document.createElement("div"), w = chart.getWidth(), h = chart.getHeight(); el.style.cssText = `position:fixed;left:-99999px;top:0;width:${w}px;height:${h}px`; document.body.append(el);
  const still = init(el, undefined, { renderer: "canvas", width: w, height: h });
  try { still.setOption({ ...chart.getOption(), animation: false }); img.src = still.getDataURL({ pixelRatio: k, backgroundColor: t.panel, excludeComponents: ["dataZoom"] }); } finally { still.dispose(); el.remove(); }
  await img.decode();
  const W = Math.max(img.width, 1500), pad = 28 * k, ih = (img.height * (W - 2 * pad)) / img.width, c = document.createElement("canvas"), x = c.getContext("2d")!;
  const foot = (o.demo ? DEMO_NOTE[o.lang] + " " : "") + SHORT_RISK[o.lang];
  x.font = `500 ${11 * k}px ${FONT}`; const lines = wrap(x, foot, W - 2 * pad);
  c.width = W; c.height = 104 * k + ih + lines.length * 16 * k + 40 * k;
  x.fillStyle = t.panel; x.fillRect(0, 0, c.width, c.height);
  x.fillStyle = t.ink; x.font = `600 ${20 * k}px ${FONT}`; x.fillText(o.title, pad, 40 * k);
  x.fillStyle = t.dim; x.font = `500 ${12.5 * k}px ${FONT}`; x.fillText(`${o.sub} · Wealth Lens`, pad, 60 * k);
  let lx = pad;
  for (const i of o.items) { x.strokeStyle = i.color; x.lineWidth = 3 * k; x.setLineDash(i.dashed ? [5 * k, 4 * k] : []); x.beginPath(); x.moveTo(lx, 81 * k); x.lineTo(lx + 16 * k, 81 * k); x.stroke(); x.fillText(i.name, lx + 23 * k, 85 * k); lx += x.measureText(i.name).width + 45 * k; }
  x.drawImage(img, pad, 100 * k, W - 2 * pad, ih);
  x.font = `500 ${11 * k}px ${FONT}`; lines.forEach((l, i) => x.fillText(l, pad, 104 * k + ih + 22 * k + i * 16 * k));
  if (o.demo) watermark(x, c.width, c.height, W / 5);
  await saveBlob(await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("png"))), "image/png")), "wealth-lens-chart.png");
}
