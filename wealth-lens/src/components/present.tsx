"use client";
import { ArrowLeft, ArrowRight, FileText, RotateCcw, X } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { strategyName } from "@/lib/copy";
import { schedule } from "@/lib/finance";
import { date, money, num, pct, signedMoney } from "@/lib/format";
import { useL, useLang, useSims, useStore, useWindow } from "@/lib/store";
import type { Strategy } from "@/lib/types";
import { Dot, useColors } from "./chart";
import { Compare } from "./compare";
import { goalResult, Goals, useGoalNames } from "./goals";
import { History } from "./history";
import { Mark } from "./mark";
import { Avatar } from "./settings";
import { InitialInput, NoFunds, PeriodPicker, QuickAmounts, RecurringInput, RiskLine, SimProblems, YearsInput } from "./shared";
import { Simulator } from "./simulator";
import { cn, Counter, Delta, Field, Modal, Panel, Segmented, Tag } from "./ui";

const rm = (v: number) => money(v);
export function Present({ onExit, onReport }: { onExit: () => void; onReport: () => void }) {
  const { settings: { consultant: me }, selected, resetSession } = useStore(), L = useL(), [step, setStep] = useState(0), [ask, setAsk] = useState(false), top = useRef<HTMLDivElement>(null);
  const steps = [L("Jumlah pelaburan", "Investment amount"), L("Tempoh pelaburan", "Investment period"), L("Bandingkan dana", "Compare funds"), L("Simulasi bulanan", "Monthly simulation"), L("Matlamat kewangan", "Financial goals"), L("Ringkasan", "Review results")];
  const move = (n: number) => { setStep(Math.max(0, Math.min(steps.length - 1, n))); top.current?.scrollTo({ top: 0 }); };
  useEffect(() => {
    document.documentElement.setAttribute("data-present", ""); document.documentElement.requestFullscreen?.().catch(() => {});
    return () => { document.documentElement.removeAttribute("data-present"); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); };
  }, []);
  useEffect(() => { const k = (e: KeyboardEvent) => { if ((e.target as HTMLElement).closest("input,textarea,[role=slider],[role=combobox],[role=dialog],[role=listbox]")) return; if (e.key === "ArrowRight") move(step + 1); if (e.key === "ArrowLeft") move(step - 1); }; addEventListener("keydown", k); return () => removeEventListener("keydown", k); });

  return <div className="fixed inset-0 z-40 flex flex-col bg-bg">
    <header className="flex items-center gap-4 border-b border-line px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))] md:px-8"><Mark className="size-9 shrink-0" /><div className="min-w-0 flex-1"><p className="truncate leading-tight font-semibold">{me.name}</p><p className="truncate text-xs text-dim">{[me.designation, me.agency, me.tagline].filter(Boolean).join(" · ")}</p></div><Avatar />
      <button type="button" className="btn btn-ghost btn-icon sm:w-auto sm:px-4" onClick={onExit} aria-label={L("Tamat persembahan", "End presentation")}><X className="size-5" /><span className="max-sm:hidden">{L("Tamat", "End")}</span></button></header>
    <main ref={top} className="min-h-0 flex-1 overflow-y-auto px-4 py-5 md:px-8"><div className="mx-auto max-w-[96rem]">
      <h1 className={cn("mb-6 text-3xl md:text-4xl", step > 1 && "mb-4 md:text-3xl")}>{[L("Berapa yang anda ingin laburkan?", "How much would you like to invest?"), L("Berapa lama anda ingin melabur?", "How long would you like to invest?"), L("Bagaimana prestasi dana ini?", "How have these funds performed?"), L("Bagaimana jika anda melabur setiap bulan?", "What if you had invested every month?"), L("Apa yang anda ingin capai?", "What do you want to achieve?"), L("Ringkasan sesi anda", "Your session at a glance")][step]}</h1>
      <AnimatePresence mode="wait"><motion.div key={step} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.22 }}>
        {step === 0 && <Amount />}{step === 1 && (selected.length ? <Time /> : <NoFunds />)}{step === 2 && (selected.length ? <div className="space-y-5"><History present /><Compare present /></div> : <NoFunds />)}{step === 3 && <Simulator present />}{step === 4 && <Goals present />}{step === 5 && <Summary onReport={onReport} onReset={() => setAsk(true)} />}
      </motion.div></AnimatePresence></div></main>
    <footer className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line bg-panel px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:px-8"><button type="button" className="btn max-sm:btn-icon" disabled={!step} onClick={() => move(step - 1)} aria-label={L("Kembali", "Back")}><ArrowLeft className="size-4" /><span className="max-sm:hidden">{L("Kembali", "Back")}</span></button>
      <nav aria-label={L("Langkah", "Steps")} className="max-lg:flex-1"><ol className="flex justify-center gap-0.5">{steps.map((s, i) => <li key={s}><button type="button" aria-current={i === step ? "step" : undefined} aria-label={`${i + 1}. ${s}`} onClick={() => move(i)} className="flex min-h-11 items-center gap-2 rounded-lg px-1.5 text-sm"><span className={cn("num grid size-7 place-items-center rounded-full border border-field text-xs font-bold", i === step && "border-transparent bg-gold text-bg", i < step && "border-gold text-gold")}>{i + 1}</span>{i === step && <span className="hidden font-semibold xl:inline">{s}</span>}</button></li>)}</ol></nav>
      <RiskLine className="order-last basis-full text-center !text-[0.7rem] !leading-snug lg:order-none lg:flex-1 lg:basis-0 lg:px-3 lg:text-left" />
      <button type="button" className="btn btn-main" disabled={step === steps.length - 1} onClick={() => move(step + 1)}>{L("Seterusnya", "Next")}<ArrowRight className="size-4" /></button></footer>
    <Modal open={ask} onClose={() => setAsk(false)} title={L("Mulakan sesi klien baharu?", "Start a new client session?")}><p className="text-sm">{L("Nama klien, jumlah, dana pilihan dan matlamat akan dikosongkan. Laporan yang sudah dimuat turun tidak terjejas.", "The client's name, amounts, chosen funds and goal will be cleared. Reports already downloaded are not affected.")}</p><div className="mt-6 flex justify-end gap-2"><button type="button" className="btn" onClick={() => setAsk(false)}>{L("Batal", "Cancel")}</button><button type="button" className="btn btn-main" onClick={() => { resetSession(); setAsk(false); move(0); }}>{L("Mula semula", "Start new")}</button></div></Modal>
  </div>;
}

function Amount() {
  const { session: s, set } = useStore(), L = useL(), lang = useLang(), year = (s.strategy === "dca" ? 0 : s.initial) + (s.strategy === "lump" ? 0 : s.recurring * { monthly: 12, quarterly: 4, yearly: 1 }[s.freq]);
  return <div className="grid items-center gap-6 lg:grid-cols-2 lg:gap-12"><div><p className="text-dim">{L("Jumlah pada tahun pertama", "Total in the first year")}</p><p className="figure mt-3 text-[clamp(3rem,9vw,6.5rem)]"><Counter value={year} format={rm} /></p><p className="mt-4 max-w-[42ch] text-lg text-dim">{s.strategy === "lump" ? L(`Satu pelaburan ${money(s.initial)}.`, `One investment of ${money(s.initial)}.`) : s.strategy === "dca" ? L(`${money(s.recurring)} setiap kali, secara berkala.`, `${money(s.recurring)} each time, at regular intervals.`) : L(`${money(s.initial)} untuk bermula, kemudian ${money(s.recurring)} setiap kali.`, `${money(s.initial)} to begin, then ${money(s.recurring)} each time.`)}</p></div>
    <Panel><div className="space-y-6"><Segmented<Strategy> label={L("Strategi", "Strategy")} value={s.strategy} onChange={(strategy) => set({ strategy })} options={(["lump", "dca", "both"] as const).map((v) => ({ v, label: strategyName(v, lang) }))} /><QuickAmounts />{s.strategy !== "dca" && <InitialInput />}{s.strategy !== "lump" && <RecurringInput />}</div></Panel></div>;
}
function Time() {
  const { session: s } = useStore(), w = useWindow(), L = useL(), lang = useLang(), rows = useSims();
  const paid = w ? schedule({ ...s, recurring: s.recurring, start: w.start, end: w.end, charge: 0, basis: "nav" }).reduce((a, x) => a + x.amount, 0) : 0;
  return <div className="space-y-5"><div className="grid items-center gap-6 lg:grid-cols-2 lg:gap-12"><div><p className="text-dim">{L("Jumlah modal sepanjang tempoh", "Total capital over the period")}</p><p className="figure mt-3 text-[clamp(3rem,9vw,6.5rem)]"><Counter value={paid} format={rm} /></p><p className="mt-4 text-lg text-dim">{w && L(`Dari ${date(w.start, lang)} hingga ${date(w.end, lang)}`, `From ${date(w.start, lang)} to ${date(w.end, lang)}`)}</p></div><Panel><div className="space-y-6"><YearsInput /><PeriodPicker /><p className="text-sm text-dim">{L("Tempoh lebih panjang memberi lebih masa untuk pulih daripada kejatuhan pasaran, tetapi tidak menghapuskan risiko.", "A longer period gives more time to recover from market falls, but does not remove the risk.")}</p></div></Panel></div><SimProblems rows={rows} /></div>;
}
function Summary({ onReport, onReset }: { onReport: () => void; onReset: () => void }) {
  const { session: s, set } = useStore(), rows = useSims(), w = useWindow(), L = useL(), lang = useLang(), names = useGoalNames(), g = s.goal, r = goalResult(g), { fund: color } = useColors();
  return <div className="space-y-5"><Panel><div className="flex flex-wrap items-end justify-between gap-4"><div className="w-full max-w-sm"><Field label={L("Nama klien (pilihan)", "Client name (optional)")}><input className="input" autoComplete="off" maxLength={80} value={s.client} onChange={(e) => set({ client: e.target.value })} /></Field></div><div className="flex flex-wrap gap-2"><button type="button" className="btn btn-main" onClick={onReport}><FileText className="size-4" />{L("Jana laporan PDF", "Generate PDF report")}</button><button type="button" className="btn" onClick={onReset}><RotateCcw className="size-4" />{L("Kosongkan sesi klien", "Reset client session")}</button></div></div></Panel>
    <Panel title={L("Jika anda telah melabur", "If you had invested")} note={w ? L(`${strategyName(s.strategy, lang)}, ${date(w.start, lang)} hingga ${date(w.end, lang)}. Prestasi sejarah.`, `${strategyName(s.strategy, lang)}, ${date(w.start, lang)} to ${date(w.end, lang)}. Historical performance.`) : undefined}><div className="grid gap-x-10 gap-y-6 md:grid-cols-2 xl:grid-cols-3">{rows.map((x) => <div key={x.fund.id}><p className="flex items-center gap-2.5 font-semibold"><Dot color={color(x.fund.id)} />{x.fund.name}</p>{x.sim.ok ? <><p className="figure mt-2 text-4xl">{money(x.sim.value)}</p><p className="mt-2 text-dim"><Delta v={x.sim.absolute} text={signedMoney(x.sim.profit)} /> {L(`atas modal ${money(x.sim.paid)}`, `on ${money(x.sim.paid)}`)}</p><p className="mt-1 text-sm text-dim">XIRR {pct(x.sim.xirr)} · {L("caj jualan", "sales charge")} {money(x.sim.charges)}</p></> : <p className="mt-2 text-dim">N/A</p>}</div>)}</div></Panel>
    <Panel title={L(`Matlamat: ${g.kind === "custom" && g.label ? g.label : names[g.kind]}`, `Goal: ${g.kind === "custom" && g.label ? g.label : names[g.kind]}`)} note={L(`Andaian ${r.plan.rate}% setahun, umur ${g.age} hingga ${g.targetAge}`, `Assuming ${r.plan.rate}% a year, age ${g.age} to ${g.targetAge}`)} action={<Tag tone="gold">{L("Unjuran hipotesis", "Hypothetical projection")}</Tag>}><dl className="grid grid-cols-2 gap-6 lg:grid-cols-4">{([[L("Anggaran nilai", "Estimated value"), money(r.value)], [L("Sasaran", "Target"), money(r.target)], [r.gap < 0 ? L("Kekurangan", "Shortfall") : L("Lebihan", "Surplus"), money(Math.abs(r.gap))], [L("Bulanan diperlukan", "Monthly needed"), r.need === null ? "N/A" : `RM${num(Math.ceil(r.need))}`]] as [string, string][]).map(([k, v]) => <div key={k}><dt className="text-sm text-dim">{k}</dt><dd className="figure mt-1.5 text-2xl">{v}</dd></div>)}</dl></Panel></div>;
}
