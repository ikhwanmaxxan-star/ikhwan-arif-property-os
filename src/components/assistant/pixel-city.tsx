"use client";
import { useEffect, useRef } from "react";

const H = 110, GROUND = 92;
type Paint = (color: string, x: number, y: number, w: number, h: number) => void;
type Light = { x: number; y: number; on: boolean };

/** Same city every visit: a small seeded generator instead of Math.random. */
function seeded(seed: number) {
  return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
}

function tower(p: Paint, cx: number) {
  // Petronas tower: stepped tiers, bright ribs, then the pinnacle.
  const tiers: [number, number][] = [[15, 40], [13, 12], [11, 9], [8, 6], [5, 5], [3, 3]];
  let y = GROUND;
  for (const [w, h] of tiers) {
    y -= h;
    const x = cx - (w >> 1);
    p("#7f97c9", x, y, w, h);
    p("#c9d8f7", x + 1, y, Math.max(1, w >> 2), h);
    p("#4d639a", x + w - Math.max(1, w >> 2), y, Math.max(1, w >> 2), h);
    for (let r = y + 1; r < y + h; r += 3) p("#ffe3a0", x + 1, r, w - 2, 1);
    p("#eef4ff", x - 1, y, w + 2, 1);
  }
  p("#eef4ff", cx, y - 8, 1, 8);
}

/** Everything that never moves, drawn once. Returns the windows that may blink. */
function drawCity(p: Paint, W: number, twin: number): Light[] {
  const rnd = seeded(118), lights: Light[] = [];
  ["#0a1436", "#0d1a45", "#122456", "#1a2f68", "#263d7b", "#3a4b88", "#57578f"].forEach((c, i) => {
    const y = i * 13;
    p(c, 0, y, W, 14);
    if (i) for (let x = i % 2; x < W; x += 2) p(c, x, y - 1, 1, 1);
  });
  for (let x = 0; x < W;) { const w = 6 + Math.floor(rnd() * 10), h = 14 + Math.floor(rnd() * 22); p("#20316a", x, GROUND - h, w, h); x += w; }
  const kl = Math.round(W * 0.76), pnb = Math.round(W * 0.92);
  // Merdeka 118: a faceted blade with a long spire.
  for (let i = 0; i < 66; i++) { const w = 13 - Math.floor(i / 9); p(i % 4 ? "#5570b0" : "#9db7ee", pnb - (w >> 1), GROUND - i, w, 1); p("#c3d5fb", pnb - (w >> 1), GROUND - i, 2, 1); }
  p("#dfe9ff", pnb, GROUND - 82, 1, 17);
  // KL Tower: thin stem, wide pod, antenna.
  p("#a9b9df", kl - 1, GROUND - 52, 3, 52);
  p("#d6e1fb", kl - 4, GROUND - 56, 9, 2); p("#f6b73c", kl - 6, GROUND - 59, 13, 3); p("#d6e1fb", kl - 4, GROUND - 62, 9, 3); p("#a9b9df", kl - 2, GROUND - 65, 5, 3);
  p("#eef4ff", kl, GROUND - 76, 1, 11);
  // Nearer blocks, kept low around the landmarks.
  for (let x = -3; x < W;) {
    const w = 9 + Math.floor(rnd() * 9), h = 10 + Math.floor(rnd() * 18);
    p("#111d44", x, GROUND - h, w, h); p("#2b3f7a", x, GROUND - h, w, 1);
    for (let a = x + 2; a < x + w - 2; a += 3) for (let b = GROUND - h + 3; b < GROUND - 2; b += 4) {
      const on = rnd() < 0.55;
      p(on ? "#ffd27a" : "#22326a", a, b, 1, 2);
      if (rnd() < 0.3) lights.push({ x: a, y: b, on });
    }
    x += w + 1;
  }
  tower(p, twin - 13); tower(p, twin + 13);
  p("#eef4ff", twin - 6, GROUND - 39, 13, 1); p("#f6b73c", twin - 6, GROUND - 38, 13, 2); p("#9db7ee", twin - 6, GROUND - 36, 13, 1);
  for (let i = 1; i < 6; i++) { p("#c9d8f7", twin - i, GROUND - 36 + i, 1, 1); p("#c9d8f7", twin + i, GROUND - 36 + i, 1, 1); }
  // Trees of the park, the raised rail line and the road.
  for (let x = 0; x < W; x += 5) { const h = 3 + Math.floor(rnd() * 3); p("#0f3b3a", x, GROUND - h, 4, h); p("#1c5a4f", x + 1, GROUND - h, 2, 1); }
  p("#0b1230", 0, GROUND, W, H - GROUND);
  p("#46568a", 0, GROUND + 3, W, 1); p("#2b3866", 0, GROUND + 4, W, 1);
  for (let x = 6; x < W; x += 22) p("#2b3866", x, GROUND + 5, 2, 5);
  p("#182244", 0, GROUND + 10, W, 8);
  for (let x = 0; x < W; x += 8) p("#4d5a86", x, GROUND + 14, 4, 1);
  return lights;
}

/** Decorative pixel-art Kuala Lumpur at night. Still for people who ask for less motion, paused when out of sight. */
export function PixelCity({ className }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current, ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)"), base = document.createElement("canvas");
    let W = 0, twin = 0, tick = 0, visible = true, timer: ReturnType<typeof setInterval> | undefined, lights: Light[] = [], stars: { x: number; y: number; k: number }[] = [];
    const p: Paint = (c, x, y, w, h) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); };
    const loop = (speed: number, span: number, from = 0) => ((from + tick * speed) % span + span) % span;

    const frame = () => {
      ctx.drawImage(base, 0, 0);
      for (const s of stars) if ((tick + s.k) % 40 > 6) p(s.k % 3 ? "#9fb4ea" : "#ffffff", s.x, s.y, 1, 1);
      for (const [y, speed, from] of [[17, 0.12, 20], [30, 0.2, 130], [10, 0.08, 230]]) {
        const x = loop(speed, W + 40, from) - 34;
        ctx.globalAlpha = 0.3; p("#b9c8f2", x, y, 26, 2); p("#b9c8f2", x + 5, y - 2, 13, 2); p("#b9c8f2", x + 9, y + 2, 20, 1); ctx.globalAlpha = 1;
      }
      const plane = W + 20 - loop(0.55, W + 160);
      p("#e6edff", plane, 7, 6, 1); p("#e6edff", plane + 5, 6, 1, 1); p("#9fb4ea", plane + 2, 8, 2, 1);
      if (tick % 10 < 4) p("#ff5a5a", plane + 3, 6, 1, 1);
      for (const [i, l] of lights.entries()) if (Math.floor((tick + i * 37) / 90) % 3 === 0) p(l.on ? "#22326a" : "#ffd27a", l.x, l.y, 1, 2);
      if (tick % 16 < 9) for (const [x, y] of [[twin - 13, GROUND - 84], [twin + 13, GROUND - 84], [Math.round(W * 0.76), GROUND - 77], [Math.round(W * 0.92), GROUND - 83]]) p("#ff5a5a", x, y, 1, 1);
      // The park fountain between the towers.
      for (let i = -2; i <= 2; i++) { const h = 5 + Math.round(3 * Math.sin(tick / 5 + i * 1.3)) - Math.abs(i); p("#8fe3ff", twin + i * 2, GROUND - h, 1, h); }
      const train = loop(1.4, W + 170) - 70;
      for (let c = 0; c < 4; c++) { const x = train + c * 15; p("#e8eefc", x, GROUND - 2, 14, 5); p("#d8343f", x, GROUND + 1, 14, 1); for (let w = 1; w < 13; w += 3) p("#ffe3a0", x + w, GROUND - 1, 2, 1); }
      for (let i = 0; i < Math.ceil(W / 34); i++) {
        const right = loop(0.9 + (i % 3) * 0.25, W + 20, i * 47) - 10, left = W + 10 - loop(0.8 + (i % 2) * 0.3, W + 20, i * 61);
        p(["#c94b55", "#4f7de0", "#e3b341"][i % 3], right, GROUND + 15, 5, 2); p("#fff3c4", right + 5, GROUND + 16, 2, 1);
        p(["#d9dff0", "#3fa58a"][i % 2], left, GROUND + 11, 5, 2); p("#fff3c4", left - 2, GROUND + 12, 2, 1); p("#ff5a5a", left + 5, GROUND + 12, 1, 1);
      }
    };
    const run = () => {
      clearInterval(timer);
      if (visible && !document.hidden && !still.matches) timer = setInterval(() => { tick++; frame(); }, 80);
    };
    const layout = () => {
      const width = Math.max(1, Math.round((canvas.clientWidth * H) / Math.max(1, canvas.clientHeight)));
      if (width === W) return;
      W = canvas.width = base.width = width; canvas.height = base.height = H;
      twin = Math.round(W * (W > 260 ? 0.39 : 0.24));
      const b = base.getContext("2d")!, rnd = seeded(57);
      lights = drawCity((c, x, y, w, h) => { b.fillStyle = c; b.fillRect(x, y, w, h); }, W, twin);
      stars = Array.from({ length: Math.round(W / 6) }, () => ({ x: Math.floor(rnd() * W), y: Math.floor(rnd() * 34), k: Math.floor(rnd() * 40) }));
      tick ||= 60;
      frame();
    };
    const size = new ResizeObserver(layout), seen = new IntersectionObserver(([e]) => { visible = e.isIntersecting; run(); });
    size.observe(canvas); seen.observe(canvas);
    document.addEventListener("visibilitychange", run); still.addEventListener("change", run);
    return () => { clearInterval(timer); size.disconnect(); seen.disconnect(); document.removeEventListener("visibilitychange", run); still.removeEventListener("change", run); };
  }, []);
  return <canvas ref={ref} aria-hidden data-pixel-city className={className} style={{ imageRendering: "pixelated" }} />;
}
