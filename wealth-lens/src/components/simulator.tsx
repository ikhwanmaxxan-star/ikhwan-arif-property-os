"use client";
import { FileText } from "lucide-react";
import { useMemo } from "react";
import { strategyName } from "@/lib/copy";
import { compact, date, money, num, pct, signedMoney } from "@/lib/format";
import { useL, useLang, useSims, useStore, useWindow } from "@/lib/store";
import { DateLines, Dot, Legend, useColors, type Line } from "./chart";
import { FundChips, FundPicker, GainChart, NoFunds, PlanInputs, PlaybackBar, SimProblems, Terms, usePlayback } from "./shared";
import { cn, Counter, Delta, Panel } from "./ui";

const rm = (v: number) => money(v), axis = (v: number) => compact(v);

export function Simulator({ present, onReport }: { present?: boolean; onReport?: () => void }) {
  const { session: s, selected, set, settings } = useStore(), rows = useSims(), w = useWindow(), L = useL(), lang = useLang(), { fund: color, t } = useColors();
  const ok = rows.filter((r) => r.sim.ok), main = ok.find((r) => r.fund.id === s.focus) ?? ok[0], sim = main?.sim.ok ? main.sim : null;
  const play = usePlayback(sim?.points.length ?? 1, `${main?.fund.id}|${sim?.start}|${sim?.end}`);
  const dates = sim?.points.map((p) => p.d) ?? [];
  const lines = useMemo<Line[]>(() => rows.filter((r) => r.sim.ok).map((r) => ({ id: r.fund.id, name: r.fund.name, color: color(r.fund.id), data: r.sim.ok ? r.sim.points.map((p) => [p.d, p.value] as [string, number]) : [] })),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- colours change with the theme and slots
    [rows, settings.theme, s.slots]);
  if (!selected.length || !w) return <NoFunds />;
  const now = sim ? sim.points[play.at ?? sim.points.length - 1] : null;
  const result: [string, string][] = sim && main ? [
    [L("Jumlah caruman", "Total contributions"), money(sim.paid)], [L(`Jumlah caj jualan (${main.charge}%)`, `Total sales charges (${main.charge}%)`), money(sim.charges)], [L("Jumlah bersih dilabur", "Net amount invested"), money(sim.net)], [L("Jumlah unit terkumpul", "Units accumulated"), num(sim.units, 2)],
    ...(sim.cash > 0 ? [[L("Agihan tunai diterima", "Cash distributions received"), money(sim.cash)] as [string, string]] : []),
    [L("Nilai akhir portfolio", "Final portfolio value"), money(sim.value)], [L("Untung / rugi bersih", "Net profit / loss"), signedMoney(sim.profit)], [L("Pulangan mutlak", "Absolute return"), pct(sim.absolute)], [L("Pulangan wang-berwajaran (XIRR)", "Money-weighted return (XIRR)"), pct(sim.xirr)], [L("Pulangan dana setahun (sebelum caj)", "Annualised fund return (before charge)"), pct(sim.fundAnnual)],
  ] : [];
  const cols = ok.map((r) => ({ ...r, s: r.sim.ok ? r.sim : null! })), top = Math.max(...cols.map((c) => c.s.value)), low = Math.min(...cols.map((c) => c.s.value));

  return <div className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex flex-wrap items-center gap-2"><FundChips focusable /><FundPicker /></div>{onReport && <button type="button" className="btn" onClick={onReport}><FileText className="size-4" />{L("Laporan PDF", "PDF report")}</button>}</div>
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,1fr)_21rem] 2xl:grid-cols-[minmax(0,1fr)_23rem]">
      <div className="space-y-5 max-lg:order-2">
        <Panel>
          {sim && main && now ? <>
            <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4"><div className="min-w-0 sm:flex-1"><p className="text-sm text-dim">{strategyName(s.strategy, lang)} · {main.fund.name} · {date(sim.start, lang)} – {date(now.d, lang)}</p><p className={cn("figure mt-2", present ? "text-[2.75rem] xl:text-[3.5rem]" : "text-[clamp(2.5rem,6vw,4.25rem)]")}>{play.at === null ? <Counter value={now.value} format={rm} /> : <span className="num">{money(now.value)}</span>}</p></div>
              <dl className="flex gap-8 text-sm"><div><dt className="text-dim">{L("Modal dicarum", "Paid in")}</dt><dd className="num mt-1 text-lg font-semibold">{money(now.paid)}</dd></div><div><dt className="text-dim">{now.value < now.paid ? L("Rugi", "Loss") : L("Untung", "Gain")}</dt><dd className="mt-1"><Delta v={now.paid ? now.value / now.paid - 1 : 0} text={signedMoney(now.value - now.paid)} className="text-lg" /></dd></div></dl></div>
            <GainChart sim={sim} color={color(main.fund.id)} name={main.fund.name} upto={play.at} className={cn("mt-4 h-[26rem]", present && "h-[max(18rem,calc(100dvh-25rem))]")} />
            <div className="mt-2 mb-5"><Legend items={[{ name: L("Nilai portfolio", "Portfolio value"), color: color(main.fund.id) }, { name: L("Modal dicarum", "Capital paid in"), color: t.muted, dashed: true }, { name: L("Untung", "Gain"), color: t.pos }, { name: L("Rugi", "Loss"), color: t.neg }]} /></div>
            <PlaybackBar p={play} dates={dates} />
          </> : <SimProblems rows={rows} />}
        </Panel>
        {sim && <SimProblems rows={rows} />}
        {sim && main && <Panel title={L("Keputusan terperinci", "Detailed results")} note={main.fund.name}><dl className="grid gap-x-10 sm:grid-cols-2">{result.map(([k, v]) => <div key={k} className="flex items-baseline justify-between gap-4 border-b border-line py-2.5"><dt className="text-sm text-dim">{k}</dt><dd className="num font-semibold">{v}</dd></div>)}</dl>
          <p className="mt-4 text-xs text-dim">{L("Setiap bayaran membeli pada NAV pertama pada atau selepas tarikhnya. Yuran pengurusan sudah termasuk dalam NAV dan tidak ditolak lagi.", "Each payment buys at the first NAV on or after its date. The management fee is already inside NAV and is not deducted again.")}</p><div className="mt-4"><Terms /></div></Panel>}
        {cols.length > 1 && <Panel title={L("Aliran tunai sama, dana berbeza", "Same cash flows, different funds")} note={L(`${date(cols[0].s.start, lang)} hingga ${date(cols[0].s.end, lang)}. Setiap dana menerima bayaran dan tarikh yang serupa.`, `${date(cols[0].s.start, lang)} to ${date(cols[0].s.end, lang)}. Every fund receives the same payments on the same dates.`)}>
          <DateLines lines={lines} format={rm} axis={axis} min={0} className="h-64" label={L("Perbandingan nilai portfolio", "Portfolio value comparison")} />
          <div className="scroll-x mt-4"><table className="w-full min-w-[38rem] text-sm"><thead><tr><th className="th">{L("Dana", "Fund")}</th><th className="th">{L("Nilai akhir", "Final value")}</th><th className="th">{L("Untung / rugi", "Profit / loss")}</th><th className="th">{L("Caj jualan", "Sales charge")}</th><th className="th">XIRR</th><th className="th">{L("Beza dengan tertinggi", "Gap to highest")}</th></tr></thead>
            <tbody>{cols.map((c) => <tr key={c.fund.id}><td className="td"><button type="button" onClick={() => set({ focus: c.fund.id })} className="flex min-h-8 items-center gap-2.5 font-semibold"><Dot color={color(c.fund.id)} />{c.fund.name}</button></td><td className="td font-semibold">{money(c.s.value)}</td><td className="td"><Delta v={c.s.absolute} text={signedMoney(c.s.profit)} /></td><td className="td">{money(c.s.charges)}</td><td className="td">{pct(c.s.xirr)}</td><td className="td">{c.s.value === top ? L("Tertinggi", "Highest") : money(c.s.value - top)}</td></tr>)}</tbody></table></div>
          <p className="mt-4 text-sm text-dim">{L(`Beza antara dana tertinggi dan terendah dalam tempoh ini ialah ${money(top - low)}. Tempoh lain boleh memberi susunan yang berbeza.`, `The gap between the highest and lowest fund over this period is ${money(top - low)}. A different period can give a different order.`)}</p></Panel>}
      </div>
      <Panel title={L("Bagaimana jika saya melabur?", "What if I invested?")} className={cn("max-lg:order-1 lg:sticky lg:overflow-y-auto lg:overscroll-contain", present ? "lg:top-0 lg:max-h-[calc(100dvh-12rem)]" : "lg:top-28 lg:max-h-[calc(100dvh-8.5rem)]")}><PlanInputs /></Panel>
    </div>
  </div>;
}
