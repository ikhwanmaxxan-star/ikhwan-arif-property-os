"use client";
import { ArrowRight, FileText, Presentation } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { finalValue, project } from "@/lib/finance";
import { compact, date, money, num, pct, signedMoney } from "@/lib/format";
import { useL, useLang, useSims, useStore, useWindow } from "@/lib/store";
import { DateLines, Legend, useColors, type Line } from "./chart";
import { go } from "./route";
import { FundChips, FundPicker, InitialInput, NoFunds, PeriodPicker, RecurringInput, SimProblems, YearsInput } from "./shared";
import { Counter, Delta, Notice, Panel, Segmented, Tag } from "./ui";
import { addMonths, yearsBetween } from "@/lib/finance";

const axis = (v: number) => compact(v);
const rm = (v: number) => money(v);
const ratio = (v: number) => pct(v);
const signed = (v: number) => signedMoney(v);

export function Overview({ onPresent, onReport }: { onPresent: () => void; onReport: () => void }) {
  const { session: s, selected, settings } = useStore(), rows = useSims(), w = useWindow(), L = useL(), lang = useLang(), { fund: color, t } = useColors();
  const [tab, setTab] = useState<"past" | "future">("past");
  const ok = rows.filter((r) => r.sim.ok), main = ok.find((r) => r.fund.id === s.focus) ?? ok[0], sim = main?.sim.ok ? main.sim : null;
  const years = w ? Math.max(1, Math.round(yearsBetween(w.start, w.end))) : 10;
  const best = [...ok].sort((a, b) => (b.sim.ok ? b.sim.fundTotal ?? -9 : -9) - (a.sim.ok ? a.sim.fundTotal ?? -9 : -9))[0];

  const past = useMemo<Line[]>(() => {
    const first = ok[0]?.sim;
    if (!first?.ok) return [];
    return [...ok.map((r) => ({ id: r.fund.id, name: r.fund.name, color: color(r.fund.id), area: r === main, data: r.sim.ok ? r.sim.points.map((p) => [p.d, p.value] as [string, number]) : [] })), { id: "paid", name: L("Modal dicarum", "Capital paid in"), color: t.muted, dashed: true, step: true, data: first.points.map((p) => [p.d, p.paid] as [string, number]) }];
    // eslint-disable-next-line react-hooks/exhaustive-deps -- rows is what ok and main are made from
  }, [rows, s.focus, settings.theme, L]);
  const plan = useCallback((rate: number) => ({ savings: s.strategy === "dca" ? 0 : s.initial, monthly: s.strategy === "lump" ? 0 : s.freq === "monthly" ? s.recurring : s.freq === "quarterly" ? s.recurring / 3 : s.recurring / 12, stepUp: s.stepUp, rate, months: years * 12 }), [s.strategy, s.initial, s.recurring, s.freq, s.stepUp, years]);
  const future = useMemo<Line[]>(() => {
    const start = w?.end ?? "2026-12-01", names = [L("Konservatif", "Conservative"), L("Sederhana", "Moderate"), L("Optimistik", "Optimistic")], hue = [t.muted, t.gold, t.pos];
    const at = (m: number) => addMonths(start, m);
    return [...s.goal.rates.map((r, i) => ({ id: `r${i}`, name: `${names[i]} ${r}%`, color: hue[i], dashed: true, data: project(plan(r)).map((p) => [at(p.m), p.value] as [string, number]) })), { id: "paid", name: L("Modal dicarum", "Capital paid in"), color: t.dim, thin: true, data: project(plan(0)).map((p) => [at(p.m), p.paid] as [string, number]) }];
  }, [plan, s.goal.rates, w?.end, L, t]);

  if (!selected.length || !w) return <NoFunds />;
  const mid = finalValue(plan(s.goal.rates[1]));
  const kpi: { label: string; value: React.ReactNode; note?: React.ReactNode }[] = sim ? [
    { label: L("Jumlah modal dilabur", "Total capital invested"), value: <Counter value={sim.paid} format={rm} />, note: L(`${num(sim.payments)} bayaran`, `${num(sim.payments)} payments`) },
    { label: L("Nilai pelaburan semasa", "Current investment value"), value: <Counter value={sim.value} format={rm} />, note: date(sim.end, lang) },
    { label: L("Untung / rugi bersih", "Net profit / loss"), value: <Counter value={sim.profit} format={signed} className={sim.profit < 0 ? "text-neg" : "text-pos"} />, note: L(`Selepas caj jualan ${money(sim.charges)}`, `After ${money(sim.charges)} sales charge`) },
    { label: L("Jumlah pulangan", "Total return"), value: <Counter value={sim.absolute} format={ratio} className={sim.absolute < 0 ? "text-neg" : "text-pos"} />, note: L("Kumulatif, atas modal", "Cumulative, on capital") },
    { label: L("Pulangan setahun", "Annualised return"), value: sim.xirr === null ? "N/A" : <Counter value={sim.xirr} format={ratio} className={sim.xirr < 0 ? "text-neg" : "text-pos"} />, note: sim.xirr === null ? L("Perlu sekurang-kurangnya 1 tahun", "Needs at least 1 year") : "XIRR" },
    { label: L("Dana pilihan berprestasi tertinggi", "Best performing selected fund"), value: best && ok.length > 1 ? <span className="text-lg leading-tight">{best.fund.name}</span> : "N/A", note: best?.sim.ok && ok.length > 1 ? <>{pct(best.sim.fundTotal)} {L("dalam tempoh ini. Bukan saranan.", "over this period. Not a recommendation.")}</> : L("Pilih sekurang-kurangnya 2 dana", "Choose at least 2 funds") },
  ] : [];

  return <div className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex flex-wrap items-center gap-2"><FundChips focusable /><FundPicker /></div>
      <div className="flex gap-2"><button type="button" className="btn" onClick={onReport}><FileText className="size-4" />{L("Laporan PDF", "PDF report")}</button><button type="button" className="btn btn-main" onClick={onPresent}><Presentation className="size-4" />{L("Mula persembahan", "Start presentation")}</button></div></div>

    <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_20rem] 2xl:grid-cols-[minmax(0,1fr)_22rem]">
      <Panel className="flex flex-col">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div aria-live="polite">{tab === "past" ? sim && main ? <><p className="text-sm text-dim">{L(`Jika dilabur dalam ${main.fund.name} sejak ${date(sim.start, lang)}`, `If invested in ${main.fund.name} since ${date(sim.start, lang)}`)}</p><p className="figure mt-2 text-[clamp(2.5rem,6vw,4.25rem)]"><Counter value={sim.value} format={rm} /></p><p className="mt-2.5 flex flex-wrap items-center gap-x-2 text-sm text-dim"><Delta v={sim.absolute} text={`${signedMoney(sim.profit)} (${pct(sim.absolute)})`} className="text-base" />{L(`daripada modal ${money(sim.paid)}`, `on ${money(sim.paid)} paid in`)}</p></> : <p className="figure text-4xl text-dim">N/A</p>
            : <><p className="text-sm text-dim">{L(`Ilustrasi ${years} tahun akan datang pada ${s.goal.rates[1]}% setahun`, `Illustration of the next ${years} years at ${s.goal.rates[1]}% a year`)}</p><p className="figure mt-2 text-[clamp(2.5rem,6vw,4.25rem)]"><Counter value={mid.value} format={rm} /></p><p className="mt-2.5 text-sm text-dim">{L(`daripada modal ${money(mid.paid)}. Tidak dijamin.`, `from ${money(mid.paid)} paid in. Not guaranteed.`)}</p></>}</div>
          <Segmented label={L("Jenis paparan", "View")} value={tab} onChange={setTab} options={[{ v: "past", label: L("Sejarah", "Historical") }, { v: "future", label: L("Unjuran hipotesis", "Hypothetical projection") }]} />
        </div>
        <div className="mt-5 min-h-72 flex-1">{tab === "past" ? past.length ? <DateLines key="past" lines={past} format={rm} axis={axis} min={0} className="h-full min-h-72 lg:min-h-[21rem]" label={L("Carta pertumbuhan pelaburan", "Investment growth chart")} /> : <SimProblems rows={rows} /> : <DateLines key="future" lines={future} format={rm} axis={axis} min={0} note={L("Hipotesis. Kadar andaian, bukan ramalan.", "Hypothetical. Assumed rates, not a forecast.")} className="h-full min-h-72 lg:min-h-[21rem]" label={L("Carta unjuran hipotesis", "Hypothetical projection chart")} />}</div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3"><Legend items={(tab === "past" ? past : future).map((l) => ({ name: l.name, color: l.color, dashed: l.dashed }))} />{tab === "future" && <Tag tone="gold">{L("Hipotesis, bukan prestasi sebenar", "Hypothetical, not actual performance")}</Tag>}</div>
      </Panel>
      <Panel title={L("Simulasi pantas", "Quick simulator")} className="lg:row-auto">
        <div className="space-y-5"><InitialInput /><RecurringInput /><YearsInput /><PeriodPicker /><button type="button" className="btn w-full" onClick={() => go("simulator")}>{L("Buka simulator penuh", "Open full simulator")}<ArrowRight className="size-4" /></button></div>
      </Panel>
    </div>
    {s.strategy !== "both" && <Notice>{s.strategy === "lump" ? L("Strategi semasa: sekali gus sahaja. Bayaran bulanan tidak dikira.", "Current strategy: lump sum only. Monthly payments are not counted.") : L("Strategi semasa: DCA sahaja. Pelaburan awal tidak dikira.", "Current strategy: DCA only. The initial investment is not counted.")}</Notice>}
    {past.length > 0 && <SimProblems rows={rows} />}
    {kpi.length > 0 && <dl className="panel grid grid-cols-2 overflow-hidden md:grid-cols-3 2xl:grid-cols-6">{kpi.map((k) => <div key={k.label} className="-mt-px -ml-px flex flex-col border-t border-l border-line p-5"><dt className="text-sm text-dim">{k.label}</dt><dd className="figure mt-2 text-[clamp(1.25rem,2.1vw,1.625rem)]">{k.value}</dd><dd className="mt-1.5 text-xs text-dim">{k.note}</dd></div>)}</dl>}
  </div>;
}
