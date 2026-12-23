"use client";
import { ImageDown, Maximize2, Minimize2, RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { mismatches } from "@/lib/copy";
import { onOrBefore, periodReturns, type Series } from "@/lib/finance";
import { compact, date, monthYear, num, pct } from "@/lib/format";
import { exportPng } from "@/lib/png";
import { useL, useLang, useStore, useWindow } from "@/lib/store";
import type { Fund } from "@/lib/types";
import { base, Chart, lineSeries, thin, tipNode, useColors, yAxis, type EChart, type EChartsOption } from "./chart";
import { FundPicker, NoFunds, PeriodPicker, PlaybackBar, usePlayback } from "./shared";
import { cn, Delta, Notice, Segmented, Tag, Toggle } from "./ui";

type ModeKey = "growth" | "total" | "year" | "month" | "drawdown" | "nav";
/** Dates commonly used for each episode. They mark the calendar; they do not alter any price. */
const EVENTS = [
  { ms: "Krisis Kewangan Global 2008", en: "2008 Global Financial Crisis", from: "2008-09-15", to: "2009-03-09" },
  { ms: "Kejatuhan COVID-19 2020", en: "2020 COVID-19 crash", from: "2020-02-19", to: "2020-03-23" },
  { ms: "Kenaikan kadar faedah 2022", en: "2022 interest rate hikes", from: "2022-03-16", to: "2023-07-26" },
];
type Track = { id: string; f: Fund; s: Series; color: string; bench: boolean };

export function History({ present }: { present?: boolean }) {
  const { selected, benchmarks, series, demo, set } = useStore(), w = useWindow(), L = useL(), lang = useLang(), { theme, t, fund: color } = useColors();
  const [mode, setMode] = useState<ModeKey>("growth"), [off, setOff] = useState<string[]>([]), [bench, setBench] = useState(false), [events, setEvents] = useState(!demo), [full, setFull] = useState(false);
  const chart = useRef<EChart | null>(null), bars = mode === "year" || mode === "month";

  const all = useMemo<Track[]>(() => {
    const out: Track[] = selected.map((f) => ({ id: f.id, f, s: series(f.id), color: color(f.id), bench: false }));
    if (bench) for (const f of selected) { const b = benchmarks.find((x) => x.id === f.benchmarkId); if (b && !out.some((o) => o.id === b.id)) out.push({ id: b.id, f: b, s: series(b.id), color: color(f.id), bench: true }); }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- color follows the theme and slots, both listed
  }, [selected, benchmarks, series, bench, theme]);
  // Hidden lines keep their place in the shared window, so toggling one never moves the others.
  const start = useMemo(() => (w ? all.reduce((a, x) => (x.s.d[0] > a ? x.s.d[0] : a), w.start) : ""), [all, w]);
  const end = w ? w.end : "", shown = useMemo(() => all.filter((x) => !off.includes(x.id)), [all, off]);
  const dates = useMemo(() => { const u = new Set<string>(); for (const x of all) for (const d of x.s.d) if (d >= start && d <= end) u.add(d); return [...u].sort(); }, [all, start, end]);
  const play = usePlayback(dates.length, `${start}|${end}|${all.map((x) => x.id).join()}`), upto = bars ? null : play.at;

  /** One value per shared date. A fund with no price that day keeps its last one. */
  const values = useMemo(() => shown.map((x) => {
    const a = Math.max(0, onOrBefore(x.s, start)), base0 = x.s.tri[a]; let i = a, peak = base0;
    return dates.map((d) => {
      while (i + 1 < x.s.d.length && x.s.d[i + 1] <= d) { i++; peak = Math.max(peak, x.s.tri[i]); }
      const v = x.s.tri[i];
      return mode === "nav" ? x.s.nav[i] : mode === "total" ? v / base0 - 1 : mode === "drawdown" ? v / peak - 1 : (10000 * v) / base0;
    });
  }), [shown, dates, start, mode]);
  const show = useCallback((v: number) => (mode === "growth" ? `RM${num(v)}` : mode === "nav" ? num(v, 4) : pct(v)), [mode]);

  const option = useMemo<EChartsOption>(() => {
    const gap = 64 * (present ? 1.18 : 1), b = base(theme, lang), ay = (v: number) => (mode === "growth" ? compact(v) : mode === "nav" ? num(v, 2) : pct(v, 0));
    const zoom = [{ id: "in", type: "inside", zoomOnMouseWheel: "ctrl", moveOnMouseMove: true, moveOnMouseWheel: false, minSpan: 1 }, { id: "bar", type: "slider", height: 26, bottom: 6, left: 4, right: gap, borderColor: "transparent", backgroundColor: "transparent", fillerColor: theme === "dark" ? "rgba(212,175,115,.12)" : "rgba(134,98,31,.1)", dataBackground: { lineStyle: { color: t.muted, opacity: 0.5 }, areaStyle: { opacity: 0.08, color: t.muted } }, selectedDataBackground: { lineStyle: { color: t.gold }, areaStyle: { opacity: 0.12, color: t.gold } }, handleSize: "120%", handleStyle: { color: t.panel, borderColor: t.gold, borderWidth: 1.5 }, moveHandleSize: 0, textStyle: { color: t.dim, fontSize: 11 }, brushSelect: false, labelFormatter: (_: number, s: string) => { const d = s?.slice?.(0, 10); return /^\d{4}-\d{2}-\d{2}/.test(d ?? "") ? monthYear(d, lang) : (s ?? ""); } }];
    if (mode === "year" || mode === "month") {
      const by = mode, r = shown.map((x) => new Map(periodReturns(x.s, by, start, end).map((p) => [p.key, p]))), keys = [...new Set(r.flatMap((m) => [...m.keys()]))].sort();
      return { ...b, grid: { left: 4, right: gap, top: 16, bottom: 66 }, xAxis: { type: "category", data: keys, axisLine: { show: false }, axisTick: { show: false }, axisLabel: { color: t.dim, formatter: (k: string) => (by === "month" ? monthYear(k + "-01", lang) : k) } }, yAxis: yAxis(theme, ay, { scale: false }),
        dataZoom: zoom.map((z) => (by === "month" ? { ...z, startValue: Math.max(0, keys.length - 24), endValue: keys.length - 1 } : { ...z, start: 0, end: 100 })),
        series: shown.map((x, i) => ({ id: x.id, name: x.f.name, type: "bar", barMaxWidth: 24, barGap: "12%", data: keys.map((k) => { const p = r[i].get(k); return p ? { value: p.r, itemStyle: { borderRadius: p.r < 0 ? [0, 0, 4, 4] : [4, 4, 0, 0], opacity: p.partial ? 0.45 : 1 } } : null; }), itemStyle: { color: x.color, ...(x.bench ? { decal: { symbol: "rect", dashArrayX: [1, 0], dashArrayY: [2, 4], rotation: -Math.PI / 4, color: "rgba(255,255,255,.45)" } } : {}) } })),
        tooltip: { ...b.tooltip, axisPointer: { type: "shadow", shadowStyle: { color: t.line } }, formatter: (q: unknown) => { const k = (q as { axisValue: string }[])[0].axisValue, some = r.some((m) => m.get(k)?.partial); return tipNode({ title: by === "month" ? monthYear(k + "-01", lang) : k, note: some ? L("Sebahagian tempoh sahaja, tidak setahun penuh.", "Part of the period only.") : undefined, rows: shown.map((x, i) => ({ color: x.color, dash: x.bench, name: x.f.name, value: pct(r[i].get(k)?.r) })) }); } } } as EChartsOption;
    }
    const idx = thin(dates.slice(0, upto === null ? undefined : upto + 1).map((_, i) => i), upto === null ? 2600 : 500);
    const mark = events ? { silent: true, itemStyle: { color: t.muted, opacity: 0.13 }, label: { show: true, color: t.dim, fontSize: 11, position: "insideTop", distance: 6, width: 110, overflow: "break" }, data: EVENTS.filter((e) => e.from <= end && e.to >= start).map((e) => [{ name: lang === "ms" ? e.ms : e.en, xAxis: e.from < start ? start : e.from }, { xAxis: e.to > end ? end : e.to }]) } : undefined;
    const flat = values.flat(), lo = Math.min(...flat), hi = Math.max(...flat), pad = (hi - lo) * 0.05;
    return { ...b, animationDuration: upto === null ? 900 : 0, animationDurationUpdate: upto === null ? 280 : 0,
      grid: { left: 4, right: gap, top: 16, bottom: 66 }, xAxis: { ...(b.xAxis as object), min: start, max: end }, yAxis: yAxis(theme, ay, upto === null ? { min: null, max: null } : { min: lo - pad, max: hi + pad }), dataZoom: zoom,
      series: shown.map((x, k) => ({ ...lineSeries({ id: x.id, name: x.f.name, color: x.color, dashed: x.bench, thin: x.bench, data: idx.map((i) => [dates[i], values[k][i]]), area: mode === "drawdown" && !x.bench }, theme), ...(k === 0 ? { markArea: mark ?? { data: [] }, markLine: mode === "total" ? { silent: true, symbol: "none", label: { show: false }, lineStyle: { color: t.dim, width: 1, type: "solid" }, data: [{ yAxis: 0 }] } : undefined } : {}) })),
      tooltip: { ...b.tooltip, axisPointer: { type: "cross", lineStyle: { color: t.dim, type: "solid" }, crossStyle: { color: t.dim, type: "solid", opacity: 0.5 }, label: { backgroundColor: t.muted, formatter: (p: { axisDimension: string; value: number }) => (p.axisDimension === "y" ? show(p.value) : new Date(p.value).toLocaleDateString(lang === "ms" ? "ms-MY" : "en-MY", { day: "numeric", month: "short", year: "numeric" })) } },
        formatter: (q: unknown) => { const i = idx[(q as { dataIndex: number }[])[0].dataIndex], ev = events && EVENTS.find((e) => e.from <= dates[i] && e.to >= dates[i]); return tipNode({ title: date(dates[i], lang), note: ev ? (lang === "ms" ? ev.ms : ev.en) : undefined, rows: shown.map((x, k) => ({ color: x.color, dash: x.bench, name: x.f.name, value: show(values[k][i]) })) }); } } } as unknown as EChartsOption;
  }, [theme, lang, mode, shown, start, end, dates, upto, values, events, show, t, L, present]);

  const reset = () => { play.stop(); setOff([]); set({ period: { kind: "years", n: 10 } }); chart.current?.dispatchAction({ type: "dataZoom", start: 0, end: 100 }); };
  const zoom = (k: number) => { const z = (chart.current?.getOption() as { dataZoom?: { start: number; end: number }[] })?.dataZoom?.[0]; if (!z) return; const mid = (z.start + z.end) / 2, half = Math.max(1, Math.min(50, ((z.end - z.start) / 2) * k)), a = Math.max(0, Math.min(100 - 2 * half, mid - half)); chart.current!.dispatchAction({ type: "dataZoom", start: a, end: a + 2 * half }); };
  const goFull = useCallback((on: boolean) => { setFull(on); if (on) document.documentElement.requestFullscreen?.().catch(() => {}); else if (document.fullscreenElement && !document.documentElement.hasAttribute("data-present")) document.exitFullscreen().catch(() => {}); }, []);
  useEffect(() => { if (!full) return; const k = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopImmediatePropagation(); goFull(false); } }; addEventListener("keydown", k, true); return () => removeEventListener("keydown", k, true); }, [full, goFull]);

  if (!w || !selected.length || !dates.length) return selected.length ? <><PeriodPicker /><Notice tone="warn">{L("Tiada harga dalam tempoh ini.", "There are no prices in this period.")}</Notice></> : <NoFunds />;
  const modes: { v: ModeKey; label: string }[] = [{ v: "growth", label: L("Pertumbuhan RM10,000", "Growth of RM10,000") }, { v: "total", label: L("Kumulatif", "Cumulative") }, { v: "year", label: L("Tahunan", "Annual") }, { v: "month", label: L("Bulanan", "Monthly") }, { v: "drawdown", label: L("Kejatuhan", "Drawdown") }, { v: "nav", label: "NAV" }];
  const title = modes.find((m) => m.v === mode)!.label + (mode === "growth" ? "" : mode === "nav" ? L(" sebenar seunit", " per unit") : " (%)"), at = play.at ?? dates.length - 1, late = start > w.start;
  const save = () => { if (chart.current) exportPng(chart.current, { title, sub: `${date(start, lang)} – ${date(end, lang)}`, items: shown.map((x) => ({ name: x.f.name, color: x.color, dashed: x.bench })), theme, lang, demo }).catch(() => toast.error(L("Imej tidak dapat dibuat.", "The image could not be created."))); };
  const warn = mismatches(selected, lang);

  const range = <div className="flex flex-wrap items-start justify-between gap-3"><PeriodPicker /><div className="flex flex-wrap gap-x-6"><Toggle label={L("Penanda aras", "Benchmark")} checked={bench} onChange={setBench} /><Toggle label={L("Peristiwa pasaran", "Market events")} checked={events} onChange={setEvents} /></div></div>;

  return <div className="space-y-5">
    <section aria-label={title} className={cn("panel flex flex-col p-5 md:p-6", full && "fixed inset-0 z-50 overflow-y-auto rounded-none border-0 pt-[max(1.25rem,env(safe-area-inset-top))]")}>
      <div className="flex flex-wrap items-center justify-between gap-3"><Segmented label={L("Jenis carta", "Chart type")} value={mode} onChange={setMode} options={modes} />
        <div className="flex gap-1"><IconBtn label={L("Zum masuk", "Zoom in")} onClick={() => zoom(0.5)}><ZoomIn /></IconBtn><IconBtn label={L("Zum keluar", "Zoom out")} onClick={() => zoom(2)}><ZoomOut /></IconBtn><IconBtn label={L("Set semula carta", "Reset chart")} onClick={reset}><RotateCcw /></IconBtn><IconBtn label={L("Simpan PNG", "Save as PNG")} onClick={save}><ImageDown /></IconBtn><IconBtn label={full ? L("Keluar skrin penuh", "Exit full screen") : L("Skrin penuh", "Full screen")} onClick={() => goFull(!full)}>{full ? <Minimize2 /> : <Maximize2 />}</IconBtn></div></div>
      {!present && <div className="mt-3">{range}</div>}
      <ul className="mt-4 flex flex-wrap items-center gap-2">{all.map((x) => { const on = !off.includes(x.id), k = shown.findIndex((s) => s.id === x.id); return <li key={x.id}><button type="button" aria-pressed={on} onClick={() => setOff(on ? (shown.length > 1 ? [...off, x.id] : off) : off.filter((o) => o !== x.id))} className={cn("flex min-h-11 items-center gap-2.5 rounded-xl border border-line px-3.5 text-sm transition-opacity", !on && "opacity-45")}><span className={cn("w-4 border-t-[3px]", x.bench && "border-dashed")} style={{ borderColor: x.color }} aria-hidden /><span className="font-semibold">{x.f.name}</span>{on && !bars && k >= 0 && <span className="num text-dim">{show(values[k][at])}</span>}</button></li>; })}<li><FundPicker /></li></ul>
      <Chart key={bars ? mode : "lines"} option={option} live={upto === null} onReady={(c) => { chart.current = c; }} label={`${title}: ${shown.map((x) => x.f.name).join(", ")}`} className={cn("mt-4", full ? "min-h-80 flex-1" : present ? "h-[max(17rem,calc(100dvh-24rem))]" : "h-[clamp(20rem,52dvh,34rem)]")} />
      {!bars && <div className="mt-4 border-t border-line pt-4"><PlaybackBar p={play} dates={dates} /></div>}
      {present && <div className="mt-4 border-t border-line pt-4">{range}</div>}
      <p className="mt-4 text-xs text-dim">{mode === "nav" ? L("NAV seunit sebenar. Ia turun apabila agihan dibayar atau unit dipecahkan, jadi jangan guna carta ini untuk membandingkan pulangan.", "Actual NAV per unit. It drops when a distribution is paid or units are split, so do not compare returns with this chart.") : L("Agihan dilabur semula, pecahan unit dilaraskan, selepas yuran pengurusan, sebelum caj jualan.", "Distributions reinvested and unit splits adjusted, after the management fee, before sales charge.")} {L("Cubit atau Ctrl + tatal untuk zum, seret untuk alih.", "Pinch or Ctrl + scroll to zoom, drag to pan.")}</p>
      {events && demo && <p className="mt-2 text-xs text-gold">{L("Peristiwa ini benar, tetapi harga demo adalah rekaan dan tidak menunjukkan kesan peristiwa tersebut.", "These events are real, but demo prices are fictional and do not show their effect.")}</p>}
    </section>
    {late && <Notice>{L(`Carta bermula ${date(start, lang)}, tarikh paling awal semua garisan mempunyai harga, supaya perbandingan adil.`, `The chart begins ${date(start, lang)}, the first date every line has a price, to keep the comparison fair.`)}</Notice>}
    {bench && selected.some((f) => !benchmarks.some((b) => b.id === f.benchmarkId)) && <Notice>{L("Sebahagian dana tiada data penanda aras yang disahkan.", "Some funds have no verified benchmark data.")}</Notice>}
    {warn.length > 0 && !present && <Notice tone="warn" title={L("Dana ini tidak serupa sepenuhnya", "These funds are not like for like")}>{warn.join(" ")}</Notice>}
    {!present && <YearTable tracks={shown} start={start} end={end} />}
  </div>;
}
const IconBtn = ({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) => <button type="button" title={label} aria-label={label} onClick={onClick} className="btn btn-ghost btn-icon [&_svg]:size-[1.15rem]">{children}</button>;

function YearTable({ tracks, start, end }: { tracks: Track[]; start: string; end: string }) {
  const L = useL(), r = tracks.map((x) => new Map(periodReturns(x.s, "year", start, end).map((p) => [p.key, p]))), keys = [...new Set(r.flatMap((m) => [...m.keys()]))].sort().reverse();
  return <details className="panel p-5 md:p-6"><summary className="font-semibold">{L("Lihat angka tahunan dalam jadual", "See the yearly figures as a table")}</summary><div className="scroll-x mt-4"><table className="w-full text-sm"><thead><tr><th className="th">{L("Tahun", "Year")}</th>{tracks.map((x) => <th key={x.id} className="th">{x.f.name}</th>)}</tr></thead><tbody>{keys.map((k) => <tr key={k}><td className="td font-semibold">{k}{r.some((m) => m.get(k)?.partial) && <span className="ml-2"><Tag>{L("sebahagian", "part")}</Tag></span>}</td>{r.map((m, i) => <td key={tracks[i].id} className="td"><Delta v={m.get(k)?.r} /></td>)}</tr>)}</tbody></table></div></details>;
}
