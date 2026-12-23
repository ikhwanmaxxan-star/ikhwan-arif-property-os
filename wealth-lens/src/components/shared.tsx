"use client";
import { ChevronsUpDown, FastForward, Pause, Play, Plus, RotateCcw, Search, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { category, DEMO_NOTE, failText, freqName, SHORT_RISK, strategyName, TERMS } from "@/lib/copy";
import { addMonths, yearsBetween, type Sim } from "@/lib/finance";
import { compact, date, money, signedMoney, today } from "@/lib/format";
import { MAX_FUNDS, useL, useLang, useStore, useWindow, type SimRow } from "@/lib/store";
import type { Fund, Freq, Strategy } from "@/lib/types";
import { base, Chart, Dot, lineSeries, thin, tipNode, useColors, yAxis, type EChartsOption } from "./chart";
import { cn, Notice, NumberInput, Popover, Range, Segmented, Select, Toggle } from "./ui";
import { go } from "./route";

/** Search box with a keyboard-friendly list. Funds already chosen can be removed here too. */
export function FundPicker({ list }: { list?: Fund[] }) {
  const { funds, session, toggleFund } = useStore(), L = useL(), lang = useLang(), { fund: color } = useColors();
  const [open, setOpen] = useState(false), [q, setQ] = useState(""), [at, setAt] = useState(0);
  const found = useMemo(() => { const w = q.toLowerCase().split(/\s+/).filter(Boolean); return (list ?? funds).filter((f) => { const s = `${f.name} ${f.code ?? ""} ${f.provider} ${category(f, "en")} ${category(f, "ms")}`.toLowerCase(); return w.every((x) => s.includes(x)); }).sort((a, b) => Number(b.provider === "Public Mutual") - Number(a.provider === "Public Mutual") || a.name.localeCompare(b.name)); }, [q, list, funds]);
  const full = session.ids.length >= MAX_FUNDS;
  return <Popover open={open} onOpenChange={(o) => { setOpen(o); setQ(""); setAt(0); }} className="w-[min(26rem,calc(100vw-2rem))]" trigger={<button type="button" className="btn"><Plus className="size-4" />{L("Pilih dana", "Choose funds")}<ChevronsUpDown className="size-4 text-dim" /></button>}>
    <div className="relative"><Search className="absolute top-3.5 left-3.5 size-4 text-dim" /><input autoFocus role="combobox" aria-expanded aria-controls="fund-list" aria-activedescendant={found[at] ? `opt-${found[at].id}` : undefined} aria-label={L("Cari dana", "Search funds")} className="input !pl-10" placeholder={L("Nama, kod atau syarikat", "Name, code or provider")} value={q} onChange={(e) => { setQ(e.target.value); setAt(0); }}
      onKeyDown={(e) => { if (e.key === "ArrowDown") { e.preventDefault(); setAt(Math.min(at + 1, found.length - 1)); } else if (e.key === "ArrowUp") { e.preventDefault(); setAt(Math.max(at - 1, 0)); } else if (e.key === "Enter" && found[at]) { e.preventDefault(); toggleFund(found[at].id); } }} /></div>
    <ul id="fund-list" role="listbox" aria-multiselectable className="mt-2 max-h-72 overflow-y-auto">
      {found.map((f, i) => { const on = session.ids.includes(f.id), off = (!on && full) || (on && session.ids.length === 1); return <li key={f.id} id={`opt-${f.id}`} role="option" aria-selected={on} aria-disabled={off} onPointerMove={() => setAt(i)} onClick={() => toggleFund(f.id)} className={cn("flex min-h-12 items-center gap-3 rounded-lg px-3 py-2", i === at && "bg-raised", off && "opacity-50")}>
        <span className={cn("grid size-5 shrink-0 place-items-center rounded-md border border-field", on && "border-transparent")} style={on ? { background: color(f.id) } : undefined}>{on && <svg viewBox="0 0 12 12" className="size-3" stroke="#fff" strokeWidth="2" fill="none"><path d="m2.5 6.5 2.5 2.5 4.5-5.5" /></svg>}</span>
        <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{f.name}</span><span className="block truncate text-xs text-dim">{f.provider} · {category(f, lang)}</span></span></li>; })}
      {!found.length && <li className="px-3 py-6 text-center text-sm text-dim">{funds.length ? L("Tiada dana sepadan.", "No matching fund.") : L("Tiada dana yang disahkan.", "No verified funds yet.")}</li>}
    </ul>
    <p className="border-t border-line px-3 pt-2 pb-1 text-xs text-dim">{L(`${session.ids.length} daripada ${MAX_FUNDS} dipilih`, `${session.ids.length} of ${MAX_FUNDS} selected`)}</p>
  </Popover>;
}

/** The chosen funds. Tapping one makes it the fund the large figures describe. */
export function FundChips({ focusable, removable = true }: { focusable?: boolean; removable?: boolean }) {
  const { selected, session, set, toggleFund } = useStore(), { fund: color } = useColors(), L = useL();
  return <div className="flex flex-wrap items-center gap-2">{selected.map((f) => { const on = focusable && session.focus === f.id; return <span key={f.id} className={cn("inline-flex min-h-11 items-center rounded-xl border border-line bg-panel text-sm font-semibold", on && "border-gold")}>
    {focusable ? <button type="button" aria-pressed={on} onClick={() => set({ focus: f.id })} className="flex min-h-11 items-center gap-2.5 rounded-xl px-3.5"><Dot color={color(f.id)} />{f.name}</button> : <span className="flex items-center gap-2.5 px-3.5"><Dot color={color(f.id)} />{f.name}</span>}
    {removable && selected.length > 1 && <button type="button" onClick={() => toggleFund(f.id)} aria-label={L(`Buang ${f.name}`, `Remove ${f.name}`)} className="grid size-11 -ml-2 place-items-center rounded-xl text-dim hover:text-ink"><X className="size-4" /></button>}</span>; })}</div>;
}

export function PeriodPicker({ className }: { className?: string }) {
  const { session: { period }, set } = useStore(), w = useWindow(), L = useL(), lang = useLang();
  const v = period.kind === "years" ? ([1, 3, 5, 10].includes(period.n) ? String(period.n) : null) : period.kind;
  return <div className={cn("min-w-0", className)}>
    <Segmented className="flex-wrap" label={L("Tempoh", "Period")} value={v} onChange={(x) => set({ period: x === "inception" ? { kind: "inception" } : x === "custom" ? { kind: "custom", start: w?.start ?? "2016-01-01", end: w?.end ?? today() } : { kind: "years", n: Number(x) } })}
      options={[...["1", "3", "5", "10"].map((n) => ({ v: n, label: L(`${n}T`, `${n}Y`), title: L(`${n} tahun`, `${n} years`) })), { v: "inception", label: L("Sejak mula", "Inception") }, { v: "custom", label: L("Pilih tarikh", "Custom") }]} />
    {period.kind === "custom" && w && <div className="mt-2 grid grid-cols-2 gap-2">
      <DateInput label={L("Mula", "Start")} value={period.start} min={w.earliest} max={period.end} onChange={(start) => set({ period: { ...period, start } })} />
      <DateInput label={L("Tamat", "End")} value={period.end} min={period.start} max={w.last} onChange={(end) => set({ period: { ...period, end } })} /></div>}
    {period.kind === "inception" && w && w.first !== w.earliest && <p className="mt-2 text-xs text-dim">{L(`Bermula ${date(w.first, lang)}, apabila semua dana pilihan sudah wujud, supaya tempohnya sama.`, `Begins ${date(w.first, lang)}, once every chosen fund existed, so the period is the same for all.`)}</p>}
    {period.kind === "custom" && <p className="mt-2 text-xs text-dim">{L("Tempoh pilihan sendiri boleh memberi gambaran yang terlalu baik atau buruk. Bandingkan juga dengan 3, 5 dan 10 tahun.", "A hand-picked period can look unusually good or bad. Compare it with 3, 5 and 10 years too.")}</p>}
  </div>;
}
/** Applies a date only once it is complete, so typing a year does not flicker the charts. */
export function DateInput({ label, value, onChange, min, max }: { label: string; value: string; onChange: (v: string) => void; min?: string; max?: string }) {
  const [bad, setBad] = useState<string | null>(null);
  return <label className="block text-xs font-medium text-dim">{label}<input type="date" className="input mt-1 !px-2.5 text-ink" value={bad ?? value} min={min} max={max} onBlur={() => setBad(null)} onChange={(e) => { const v = e.target.value; if (v && v >= "1900" && (!min || v >= min) && (!max || v <= max)) { setBad(null); onChange(v); } else setBad(v); }} /></label>;
}

const QUICK = [100, 300, 500, 1000, 2000, 3000, 5000, 10000];
export function QuickAmounts() {
  const { session: s, set } = useStore(), L = useL(), lump = s.strategy === "lump", v = lump ? s.initial : s.recurring;
  return <div role="group" aria-label={lump ? L("Jumlah pantas: pelaburan awal", "Quick amounts: initial investment") : L("Jumlah pantas: pelaburan berkala", "Quick amounts: regular investment")} className="grid grid-cols-4 gap-1.5">{QUICK.map((q) => <button key={q} type="button" aria-pressed={v === q} onClick={() => set(lump ? { initial: q } : { recurring: q })} className={cn("num min-h-11 rounded-xl border border-line text-[0.8125rem] font-semibold tracking-tight transition-colors hover:border-field", v === q && "border-gold bg-gold/10")}>RM{q.toLocaleString("en-MY")}</button>)}</div>;
}
export const InitialInput = () => { const { session: s, set } = useStore(), L = useL(); return <Range label={L("Pelaburan awal", "Initial investment")} value={s.initial} max={1000000} curve prefix="RM" onChange={(initial) => set({ initial })} />; };
export const RecurringInput = () => { const { session: s, set } = useStore(), L = useL(); const n = { monthly: L("Pelaburan bulanan", "Monthly investment"), quarterly: L("Pelaburan setiap suku tahun", "Quarterly investment"), yearly: L("Pelaburan tahunan", "Yearly investment") }[s.freq]; return <Range label={n} value={s.recurring} max={50000} curve prefix="RM" onChange={(recurring) => set({ recurring })} />; };
export const YearsInput = () => { const { session: { period }, set } = useStore(), w = useWindow(), L = useL(); const n = period.kind === "years" ? period.n : w ? Math.max(1, Math.round(yearsBetween(w.start, w.end))) : 10; return <Range label={L("Tempoh pelaburan", "Investment period")} value={n} min={1} max={20} suffix={L("tahun", "years")} onChange={(x) => set({ period: { kind: "years", n: x } })} />; };

export function PlanInputs() {
  const { session: s, set, settings, setSettings } = useStore(), L = useL(), lang = useLang();
  return <div className="space-y-5">
    <Segmented<Strategy> label={L("Strategi pelaburan", "Investment strategy")} value={s.strategy} onChange={(strategy) => set({ strategy })} options={(["lump", "dca", "both"] as const).map((v) => ({ v, label: strategyName(v, lang) }))} />
    <QuickAmounts />
    {s.strategy !== "dca" && <InitialInput />}
    {s.strategy !== "lump" && <RecurringInput />}
    <YearsInput />
    <PeriodPicker />
    {s.strategy !== "lump" && <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 2xl:grid-cols-2">
      <Select<Freq> label={L("Kekerapan", "Frequency")} value={s.freq} onChange={(freq) => set({ freq })} options={(["monthly", "quarterly", "yearly"] as const).map((v) => ({ v, label: freqName(v, lang) }))} />
      <div><span className="mb-1.5 block text-sm font-medium">{L("Kenaikan tahunan", "Yearly increase")}</span><NumberInput label={L("Kenaikan tahunan", "Yearly increase")} value={s.stepUp} max={50} dp={1} suffix="%" onChange={(stepUp) => set({ stepUp })} /></div></div>}
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 2xl:grid-cols-2">
      <div><span className="mb-1.5 flex items-center justify-between text-sm font-medium">{L("Caj jualan", "Sales charge")}{s.charge !== null && <button type="button" className="text-xs text-dim underline underline-offset-2" onClick={() => set({ charge: null })}>{L("Ikut dana", "Use fund's")}</button>}</span><NumberInput label={L("Caj jualan", "Sales charge")} value={s.charge} max={10} dp={2} suffix="%" allowEmpty={() => set({ charge: null })} onChange={(charge) => set({ charge })} />{s.charge === null && <span className="mt-1 block text-xs text-dim">{L("Kosong: guna caj maksimum setiap dana.", "Blank: uses each fund's maximum charge.")}</span>}</div>
      <Select label={L("Kiraan caj", "Charge method")} value={settings.basis} onChange={(basis) => setSettings((x) => ({ ...x, basis }))} options={[{ v: "nav", label: L("% daripada NAV", "% of NAV") }, { v: "gross", label: L("% daripada jumlah", "% of amount") }]} /></div>
    <Toggle label={L("Labur semula agihan", "Reinvest distributions")} note={s.reinvest ? L("Agihan membeli unit tambahan pada NAV hari itu.", "Distributions buy more units at that day's NAV.") : L("Agihan dikira sebagai tunai yang diterima.", "Distributions are counted as cash received.")} checked={s.reinvest} onChange={(reinvest) => set({ reinvest })} />
  </div>;
}

const SPEEDS = [1, 2, 5, 10] as const;
/** Steps through `n` positions. The whole history takes 40 seconds at 1x. */
export function usePlayback(n: number, resetKey: string) {
  const [state, setState] = useState<{ at: number; key: string } | null>(null), [playing, setPlaying] = useState(false), [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(2);
  const cur = state && state.key === resetKey ? Math.min(state.at, n - 1) : null, pos = useRef(0);
  const seek = useCallback((at: number | null) => { pos.current = at ?? 0; setState(at === null ? null : { at, key: resetKey }); }, [resetKey]);
  const active = playing && state?.key === resetKey;
  useEffect(() => {
    if (!active) return;
    let id = 0, last: number | null = null, drawn = 0;
    const tick = (t: number) => {
      pos.current += ((t - (last ?? t)) / 40000) * n * speed; last = t;
      if (pos.current >= n - 1) { setState(null); setPlaying(false); return; }
      if (t - drawn > 45) { drawn = t; setState({ at: Math.floor(pos.current), key: resetKey }); }
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [active, speed, n, resetKey]);
  return { at: cur, playing: active, speed, setSpeed, seek, toggle: () => { if (active) return setPlaying(false); if (cur === null) seek(0); setPlaying(true); }, stop: () => { setPlaying(false); seek(null); } };
}
export function PlaybackBar({ p, dates }: { p: ReturnType<typeof usePlayback>; dates: string[] }) {
  const L = useL(), lang = useLang(), n = dates.length, at = p.at ?? n - 1;
  return <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
    <button type="button" onClick={p.toggle} className="btn btn-main">{p.playing ? <Pause className="size-4 fill-current" /> : <Play className="size-4 fill-current" />}{p.playing ? L("Jeda", "Pause") : L("Main", "Play")}</button>
    <div className="order-last flex min-w-full items-center gap-3 md:order-none md:min-w-0 md:flex-1"><input type="range" min={0} max={n - 1} value={at} onChange={(e) => p.seek(Number(e.target.value))} aria-label={L("Garis masa", "Timeline")} aria-valuetext={date(dates[at], lang)} className="h-9 min-w-0 flex-1 accent-(--gold)" /><span className="num w-24 shrink-0 text-right text-sm font-semibold">{date(dates[at], lang)}</span></div>
    <div className="flex items-center gap-2"><FastForward className="size-4 text-dim" aria-hidden /><Segmented label={L("Kelajuan", "Speed")} value={p.speed} onChange={p.setSpeed} options={SPEEDS.map((v) => ({ v, label: `${v}×` }))} />
      <button type="button" className="btn btn-ghost btn-icon" onClick={p.stop} disabled={p.at === null} aria-label={L("Kembali ke penuh", "Back to full view")}><RotateCcw className="size-4" /></button></div>
  </div>;
}

/** Value, money paid in, and the gain or loss between them on its own scale underneath. */
export function GainChart({ sim, color, name, upto, className }: { sim: Sim; color: string; name: string; upto: number | null; className?: string }) {
  const { theme, t } = useColors(), L = useL(), lang = useLang();
  const option = useMemo<EChartsOption>(() => {
    const b = base(theme, lang), pts = thin(upto === null ? sim.points : sim.points.slice(0, upto + 1), 700), val = (f: (p: (typeof pts)[number]) => number) => pts.map((p) => [p.d, f(p)] as [string, number]);
    const max = Math.max(...sim.points.map((p) => Math.max(p.value, p.paid))), gains = sim.points.map((p) => p.value - p.paid);
    const x = (i: number, show: boolean) => ({ ...(b.xAxis as object), gridIndex: i, min: sim.start, max: sim.end, axisLabel: { ...(b.xAxis as { axisLabel: object }).axisLabel, show } });
    const y = (i: number, extra: object) => ({ ...(yAxis(theme, (v) => compact(v), extra) as object), gridIndex: i });
    const area = (id: string, c: string, data: [string, number][]) => ({ ...lineSeries({ id, name: id, color: c, data, thin: true }, theme), xAxisIndex: 1, yAxisIndex: 1, areaStyle: { color: c, opacity: 0.18 } });
    return { ...b, animationDurationUpdate: upto === null ? 280 : 0, animationDuration: upto === null ? 900 : 0,
      grid: [{ left: 4, right: 68, top: 12, bottom: "33%" }, { left: 4, right: 68, top: "75%", bottom: 28 }], axisPointer: { link: [{ xAxisIndex: "all" }] },
      xAxis: [x(0, false), x(1, true)], yAxis: [y(0, { min: 0, max: upto === null ? undefined : max }), y(1, { splitNumber: 1, scale: false, ...(upto === null ? {} : { min: Math.min(0, ...gains), max: Math.max(0, ...gains) }) })],
      series: [lineSeries({ id: "value", name, color, data: val((p) => p.value), area: true }, theme), lineSeries({ id: "paid", name: "paid", color: t.muted, data: val((p) => p.paid), dashed: true, step: true }, theme), area("gain", t.pos, val((p) => Math.max(0, p.value - p.paid))), area("loss", t.neg, val((p) => Math.min(0, p.value - p.paid)))],
      tooltip: { ...b.tooltip, formatter: (q: unknown) => { const i = (q as { dataIndex: number }[])[0].dataIndex, p = pts[i], g = p.value - p.paid; return tipNode({ title: date(p.d, lang), rows: [{ color, name: L("Nilai portfolio", "Portfolio value"), value: money(p.value) }, { color: t.muted, dash: true, name: L("Modal dicarum", "Capital paid in"), value: money(p.paid) }, { color: g < 0 ? t.neg : t.pos, name: g < 0 ? L("Rugi", "Loss") : L("Untung", "Gain"), value: signedMoney(g) }] }); } } } as EChartsOption;
  }, [sim, color, name, upto, theme, t, lang, L]);
  return <Chart option={option} className={className} label={L(`Nilai pelaburan dalam ${name}: ${money(sim.value)} daripada modal ${money(sim.paid)}`, `Value of the investment in ${name}: ${money(sim.value)} from ${money(sim.paid)} paid in`)} />;
}

/** Explains, per fund, why its history cannot answer the question. */
export function SimProblems({ rows }: { rows: SimRow[] }) {
  const L = useL(), lang = useLang(), bad = rows.filter((r) => !r.sim.ok), unknown = rows.filter((r) => r.sim.ok && !r.chargeKnown);
  if (!bad.length && !unknown.length) return null;
  return <div className="space-y-2">{bad.map((r) => <Notice key={r.fund.id} tone="warn" title={L(`Simulasi tidak tersedia: ${r.fund.name}`, `Simulation unavailable: ${r.fund.name}`)}>{r.sim.ok ? null : failText(r.sim, lang)}</Notice>)}
    {unknown.length > 0 && <Notice tone="warn">{L(`Caj jualan tidak direkodkan untuk ${unknown.map((r) => r.fund.name).join(", ")}, jadi tiada caj ditolak. Masukkan kadar sebenar.`, `No sales charge is recorded for ${unknown.map((r) => r.fund.name).join(", ")}, so none is deducted. Enter the actual rate.`)}</Notice>}</div>;
}

export function Terms() {
  const L = useL(), lang = useLang();
  return <details className="rounded-xl border border-line px-4 text-sm"><summary className="min-h-11 py-3 font-semibold">{L("Maksud istilah", "What these terms mean")}</summary><dl className="grid gap-x-8 gap-y-3 pb-4 sm:grid-cols-2">{TERMS[lang].map(([k, v]) => <div key={k}><dt className="font-semibold">{k}</dt><dd className="text-dim">{v}</dd></div>)}</dl></details>;
}

/** Shown wherever Verified Data Mode has nothing confirmed to display. */
export function NoFunds() {
  const L = useL(), { setSettings } = useStore();
  return <div className="panel grid justify-items-start gap-4 p-8 md:p-12"><h2 className="text-2xl">{L("Belum ada dana yang disahkan", "No verified funds yet")}</h2><p className="max-w-[60ch] text-dim">{L("Mod Data Disahkan hanya memaparkan dana yang harganya telah diimport daripada sumber rasmi dan disahkan oleh anda. Import sejarah NAV untuk bermula.", "Verified Data Mode only shows funds whose prices were imported from an official source and confirmed by you. Import NAV history to begin.")}</p>
    <div className="flex flex-wrap gap-3"><button type="button" className="btn btn-main" onClick={() => go("data")}>{L("Buka Pengurusan Data", "Open Data Management")}</button><button type="button" className="btn" onClick={() => setSettings((s) => ({ ...s, mode: "demo" }))}>{L("Guna Mod Demo", "Use Demo Mode")}</button></div></div>;
}
export function RiskLine({ className }: { className?: string }) {
  const lang = useLang(), { demo } = useStore();
  return <p className={cn("text-xs leading-relaxed text-dim", className)}>{demo && <strong className="text-gold">{DEMO_NOTE[lang]} </strong>}{SHORT_RISK[lang]}</p>;
}
export const startOf = (end: string, years: number) => addMonths(end, -12 * years);
