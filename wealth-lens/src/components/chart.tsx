"use client";
import { BarChart, LineChart, PieChart } from "echarts/charts";
import { AriaComponent, DataZoomComponent, GridComponent, MarkAreaComponent, MarkLineComponent, TooltipComponent } from "echarts/components";
import * as echarts from "echarts/core";
import { CanvasRenderer } from "echarts/renderers";
import type { EChartsOption } from "echarts/types/dist/shared";
import { useEffect, useMemo, useRef } from "react";
import type { Lang, Theme } from "@/lib/store";
import { useLang, useStore } from "@/lib/store";
import { date as fmtDate, months } from "@/lib/format";
import { cn } from "./ui";

echarts.use([LineChart, BarChart, PieChart, GridComponent, TooltipComponent, DataZoomComponent, MarkLineComponent, MarkAreaComponent, AriaComponent, CanvasRenderer]);
export type EChart = echarts.EChartsType;
export type { EChartsOption };

/** One colour per fund slot, checked for colour-blind separation and contrast on each background. */
export const SERIES: Record<Theme, string[]> = { dark: ["#10b981", "#b98a2f", "#3b82f6", "#d6568e", "#8b6cf6"], light: ["#0e9f6e", "#b7791f", "#2f6fed", "#c2417a", "#7a5af0"] };
export const TOKENS: Record<Theme, { ink: string; dim: string; line: string; panel: string; bg: string; pos: string; neg: string; gold: string; muted: string }> = {
  dark: { ink: "#f8fafc", dim: "#a3b1c6", line: "rgba(148,163,184,0.14)", panel: "#111c30", bg: "#0b1220", pos: "#34d399", neg: "#f87171", gold: "#d4af73", muted: "#8494aa" },
  light: { ink: "#0b1220", dim: "#526177", line: "#e6ebf2", panel: "#ffffff", bg: "#f8fafc", pos: "#047857", neg: "#be3a34", gold: "#86621f", muted: "#7688a0" },
};
export const FONT = '"Manrope Variable", system-ui, sans-serif';
export function useColors() { const { settings: { theme }, session } = useStore(); return { theme, t: TOKENS[theme], fund: (id: string) => SERIES[theme][session.slots[id] ?? 0] }; }

export function Chart({ option, className, label, onReady, live = true }: { option: EChartsOption; className?: string; label: string; onReady?: (c: EChart | null) => void; live?: boolean }) {
  const el = useRef<HTMLDivElement>(null), chart = useRef<EChart | null>(null), ready = useRef(onReady);
  useEffect(() => { ready.current = onReady; });
  useEffect(() => {
    const c = echarts.init(el.current!, undefined, { renderer: "canvas" });
    chart.current = c; ready.current?.(c);
    const o = new ResizeObserver(() => c.resize());
    o.observe(el.current!);
    return () => { o.disconnect(); ready.current?.(null); c.dispose(); chart.current = null; };
  }, []);
  useEffect(() => { chart.current?.setOption(option, { replaceMerge: ["series"], lazyUpdate: live }); }, [option, live]);
  return <div ref={el} role="img" aria-label={label} className={cn("h-80 w-full touch-pan-y", className)} />;
}

export type Tip = { title: string; note?: string; rows: { color?: string; dash?: boolean; name: string; value: string }[] };
/** Built with DOM nodes, not HTML text: fund names can come from imported files. */
export function tipNode(tip: Tip): HTMLElement {
  const el = (tag: string, css: string, text?: string) => { const n = document.createElement(tag); n.style.cssText = css; if (text !== undefined) n.textContent = text; return n; };
  const box = el("div", "min-width:180px;max-width:290px");
  box.append(el("div", "font-size:12px;font-weight:600;opacity:.75;margin-bottom:6px", tip.title));
  for (const r of tip.rows) {
    const row = el("div", "display:flex;align-items:center;gap:8px;line-height:1.75");
    row.append(el("span", `flex:none;width:12px;height:0;border-top:3px ${r.dash ? "dotted" : "solid"} ${r.color ?? "transparent"};border-radius:2px`));
    row.append(el("span", "flex:1;opacity:.8;overflow:hidden;text-overflow:ellipsis;white-space:nowrap", r.name), el("span", "font-weight:700;font-variant-numeric:tabular-nums", r.value));
    box.append(row);
  }
  if (tip.note) box.append(el("div", "font-size:11.5px;opacity:.75;margin-top:6px;white-space:normal", tip.note));
  return box;
}
const rem = () => (typeof document === "undefined" ? 1 : parseFloat(getComputedStyle(document.documentElement).fontSize) / 16);

export function base(theme: Theme, lang: Lang): EChartsOption {
  const t = TOKENS[theme], k = rem();
  return {
    textStyle: { fontFamily: FONT, color: t.dim, fontSize: 12 * k }, animationDuration: 900, animationEasing: "cubicOut", animationDurationUpdate: 280, aria: { enabled: false },
    grid: { left: 4, right: 14, top: 16, bottom: 4, outerBoundsMode: "same", outerBoundsContain: "axisLabel" },
    tooltip: { trigger: "axis", confine: true, backgroundColor: t.panel, borderColor: t.line, borderWidth: 1, padding: [10, 14], extraCssText: "border-radius:14px;box-shadow:0 18px 40px -18px rgba(0,0,0,.55)", textStyle: { color: t.ink, fontFamily: FONT, fontSize: 13 * k }, axisPointer: { type: "line", lineStyle: { color: t.dim, width: 1, type: "solid" } }, transitionDuration: 0.08 },
    xAxis: { type: "time", axisLine: { show: false }, axisTick: { show: false }, splitLine: { show: false }, axisLabel: { color: t.dim, fontSize: 12 * k, hideOverlap: true, margin: 12, formatter: (v: number) => { const d = new Date(v); return d.getMonth() === 0 && d.getDate() < 5 ? `${d.getFullYear()}` : `${months(lang)[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`; } } },
    yAxis: yAxis(theme, String),
  };
}
export function yAxis(theme: Theme, format: (v: number) => string, extra: object = {}): NonNullable<EChartsOption["yAxis"]> {
  const t = TOKENS[theme];
  return { type: "value", scale: true, position: "right", splitNumber: 4, axisLine: { show: false }, axisTick: { show: false }, axisLabel: { color: t.dim, fontSize: 12 * rem(), formatter: format }, splitLine: { lineStyle: { color: t.line } }, ...extra };
}

export type Line = { id: string; name: string; color: string; data: [string, number | null][]; area?: boolean; dashed?: boolean; thin?: boolean; step?: boolean; end?: boolean };
/** At most `cap` points: enough for any screen, and always keeps the last one. */
export function thin<T>(a: T[], cap: number): T[] { if (a.length <= cap) return a; const k = Math.ceil(a.length / cap), out: T[] = []; for (let i = 0; i < a.length; i += k) out.push(a[i]); if (out[out.length - 1] !== a[a.length - 1]) out.push(a[a.length - 1]); return out; }
export function lineSeries(l: Line, theme: Theme): object {
  return { id: l.id, name: l.name, type: "line", data: l.data, showSymbol: false, symbol: "circle", symbolSize: 9, step: l.step ? "end" : undefined, connectNulls: false, z: l.area ? 4 : 3, itemStyle: { color: l.color, borderColor: TOKENS[theme].panel, borderWidth: 2 }, lineStyle: { color: l.color, width: l.thin ? 1.5 : 2.25, type: l.dashed ? [6, 5] : "solid", cap: "round", join: "round" }, areaStyle: l.area ? { color: l.color, opacity: 0.1 } : undefined, emphasis: { disabled: true } };
}

/** A line chart over dates with one tooltip that lists every line. */
export function DateLines({ lines, format, axis, className, label, note, onReady, min }: { lines: Line[]; format: (v: number) => string; axis: (v: number) => string; className?: string; label: string; note?: string; onReady?: (c: EChart | null) => void; min?: number }) {
  const { settings: { theme } } = useStore(), lang = useLang();
  const option = useMemo<EChartsOption>(() => {
    const b = base(theme, lang);
    return { ...b, yAxis: yAxis(theme, axis, min === undefined ? {} : { min }), series: lines.map((l) => lineSeries({ ...l, data: thin(l.data, 900) }, theme)) as EChartsOption["series"],
      tooltip: { ...b.tooltip, formatter: (p: unknown) => { const a = p as { seriesId: string; value: [string, number] }[]; return tipNode({ title: fmtDate(a[0].value[0], lang), note, rows: a.filter((x) => x.value[1] !== null).map((x) => { const l = lines.find((y) => y.id === x.seriesId)!; return { color: l.color, dash: l.dashed, name: l.name, value: format(x.value[1]) }; }) }); } } } as EChartsOption;
  }, [lines, theme, lang, format, axis, note, min]);
  return <Chart option={option} className={className} label={label} onReady={onReady} />;
}

export const Legend = ({ items }: { items: { name: string; color: string; dashed?: boolean; value?: React.ReactNode }[] }) => (
  <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-sm">{items.map((i) => <li key={i.name} className="flex items-center gap-2"><span aria-hidden className={cn("w-4 border-t-[3px]", i.dashed && "border-dashed")} style={{ borderColor: i.color }} /><span className="text-dim">{i.name}</span>{i.value}</li>)}</ul>
);
export const Dot = ({ color }: { color: string }) => <span aria-hidden className="inline-block size-2.5 shrink-0 rounded-full" style={{ background: color }} />;

export function Donut({ data, label }: { data: { name: string; pct: number }[]; label: string }) {
  const { theme, t } = useColors();
  const colors = [...SERIES[theme], t.muted], shown = data.length > 6 ? [...data.slice(0, 5), { name: "…", pct: data.slice(5).reduce((a, x) => a + x.pct, 0) }] : data;
  const option: EChartsOption = { tooltip: { trigger: "item", confine: true, backgroundColor: t.panel, borderColor: t.line, padding: [8, 12], textStyle: { color: t.ink, fontFamily: FONT }, formatter: (p: unknown) => { const x = p as { name: string; value: number; color: string }; return tipNode({ title: label, rows: [{ color: x.color, name: x.name, value: `${x.value}%` }] }); } },
    series: [{ id: "d", type: "pie", radius: ["64%", "92%"], label: { show: false }, itemStyle: { borderColor: t.panel, borderWidth: 2, borderRadius: 4 }, emphasis: { scaleSize: 4 }, data: shown.map((s, i) => ({ name: s.name, value: s.pct, itemStyle: { color: colors[i] } })) }] };
  return <div className="flex flex-wrap items-center gap-6"><Chart option={option} label={label} className="size-40 shrink-0" /><ul className="min-w-40 flex-1 space-y-1.5 text-sm">{shown.map((s, i) => <li key={s.name} className="flex items-center gap-2.5"><Dot color={colors[i]} /><span className="flex-1 truncate text-dim">{s.name}</span><span className="num font-semibold">{s.pct}%</span></li>)}</ul></div>;
}
