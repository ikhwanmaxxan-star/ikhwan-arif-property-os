"use client";
import { Building2, GraduationCap, House, Moon, Palmtree, Target, Trophy } from "lucide-react";
import { motion } from "framer-motion";
import { useMemo, useState } from "react";
import { addMonths, finalValue, inflate, monthsToTarget, project, realValue, requiredMonthly } from "@/lib/finance";
import { compact, money, num, pct, signedMoney, today } from "@/lib/format";
import { useL, useStore, type Goal, type GoalKind } from "@/lib/store";
import { DateLines, Legend, useColors, type Line } from "./chart";
import { cn, Counter, Notice, NumberInput, Panel, Range, Segmented, Stepper, Tag, Toggle } from "./ui";

const rm = (v: number) => money(v), axis = (v: number) => compact(v);
const ICON: Record<GoalKind, typeof House> = { retirement: Palmtree, education: GraduationCap, hajj: Moon, million: Trophy, house: House, freedom: Building2, custom: Target };
/** Starting points the client can change at once. They are round examples, not cost estimates. */
const PRESET: Record<GoalKind, Partial<Goal>> = { retirement: { targetAge: 60, target: 1000000 }, education: { target: 150000 }, hajj: { target: 50000 }, million: { target: 1000000 }, house: { target: 80000 }, freedom: { target: 1500000 }, custom: {} };
const SPAN: Partial<Record<GoalKind, number>> = { education: 15, hajj: 10, house: 5, freedom: 20 };

/** A fixed falling case, always shown beside the three growing ones so the picture is balanced. */
export const DOWN = -2;
export function useGoalNames(): Record<GoalKind, string> {
  const L = useL();
  return { retirement: L("Persaraan", "Retirement"), education: L("Pendidikan anak", "Children's education"), hajj: L("Haji & umrah", "Hajj & umrah"), million: L("RM1 juta pertama", "First RM1 million"), house: L("Deposit rumah", "House deposit"), freedom: L("Kebebasan kewangan", "Financial freedom"), custom: L("Matlamat sendiri", "Custom goal") };
}
export function goalResult(g: Goal, rate = g.rates[g.scenario]) {
  const months = Math.max(0, (g.targetAge - g.age) * 12), plan = { savings: g.savings, monthly: g.monthly, stepUp: g.stepUp, rate, months };
  const target = g.todayMoney ? inflate(g.target, g.inflation, months) : g.target, f = finalValue(plan), need = requiredMonthly(plan, target), hit = monthsToTarget(plan, target, Math.max(0, (100 - g.age) * 12));
  return { months, plan, target, value: f.value, paid: f.paid, growth: f.value - f.paid, need, hitAge: hit === null ? null : g.age + hit / 12, real: realValue(f.value, g.inflation, months), gap: f.value - target, progress: target ? f.value / target : 1 };
}
const ageText = (a: number, L: (m: string, e: string) => string) => { const y = Math.floor(a + 1e-6), m = Math.round((a - y) * 12); return m ? L(`${y} tahun ${m} bulan`, `${y} years ${m} months`) : L(`${y} tahun`, `${y} years`); };

export function Goals({ present }: { present?: boolean }) {
  const { session: { goal: g }, setGoal } = useStore(), L = useL(), names = useGoalNames(), { t } = useColors();
  const scenarios = useMemo(() => [L("Konservatif", "Conservative"), L("Sederhana", "Moderate"), L("Optimistik", "Optimistic")], [L]);
  const r = useMemo(() => goalResult(g), [g]), all = useMemo(() => [...g.rates, DOWN].map((x) => goalResult(g, x)), [g]), [start] = useState(today);
  const hue = useMemo(() => [t.muted, t.gold, t.pos], [t]);
  const lines = useMemo<Line[]>(() => [...g.rates.map((rate, i) => ({ id: `s${i}`, name: `${scenarios[i]} ${rate}%`, color: hue[i], dashed: i !== g.scenario, area: i === g.scenario, data: project({ ...r.plan, rate }).map((p) => [addMonths(start, p.m), p.value] as [string, number]) })), { id: "down", name: `${L("Pasaran lemah", "Weak market")} ${pct(DOWN / 100, 0)}`, color: t.neg, dashed: true, data: project({ ...r.plan, rate: DOWN }).map((p) => [addMonths(start, p.m), p.value] as [string, number]) }, { id: "paid", name: L("Modal dicarum", "Capital paid in"), color: t.dim, thin: true, data: project(r.plan).map((p) => [addMonths(start, p.m), p.paid] as [string, number]) }], [g.rates, g.scenario, r.plan, scenarios, start, L, hue, t]);
  const choose = (kind: GoalKind) => setGoal({ kind, ...PRESET[kind], ...(SPAN[kind] ? { targetAge: Math.min(100, g.age + SPAN[kind]!) } : PRESET[kind].targetAge && g.age >= PRESET[kind].targetAge! ? { targetAge: Math.min(100, g.age + 5) } : {}) });
  const milestones = [0.25, 0.5, 0.75, 1].map((p) => { const m = monthsToTarget(r.plan, r.target * p, (100 - g.age) * 12); return { p, age: m === null ? null : g.age + m / 12 }; });
  const title = g.kind === "custom" && g.label ? g.label : names[g.kind];

  return <div className="space-y-5">
    <div role="group" aria-label={L("Matlamat", "Goal")} className="no-bar flex gap-2 overflow-x-auto pb-1">{(Object.keys(names) as GoalKind[]).map((k) => { const I = ICON[k]; return <button key={k} type="button" aria-pressed={g.kind === k} onClick={() => choose(k)} className={cn("flex min-h-12 shrink-0 items-center gap-2.5 rounded-xl border border-line bg-panel px-4 text-sm font-semibold", g.kind === k && "border-gold bg-gold/10")}><I className="size-4 text-gold" />{names[k]}</button>; })}</div>
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,1fr)_21rem] 2xl:grid-cols-[minmax(0,1fr)_23rem]">
      <div className="space-y-5 max-lg:order-2">
        <Panel title={title} note={L(`Dari umur ${g.age} hingga ${g.targetAge}, pada andaian ${r.plan.rate}% setahun`, `From age ${g.age} to ${g.targetAge}, assuming ${r.plan.rate}% a year`)} action={<Tag tone="gold">{L("Unjuran hipotesis", "Hypothetical projection")}</Tag>}>
          <div className="grid grid-cols-[minmax(0,1fr)] items-center gap-8 md:grid-cols-[13rem_minmax(0,1fr)]">
            <Ring value={r.progress} label={L("daripada sasaran", "of target")} />
            <div><p className="text-sm text-dim">{L("Anggaran nilai pelaburan masa hadapan", "Estimated future investment value")}</p><p className="figure mt-1.5 text-[clamp(2.25rem,5vw,3.5rem)]"><Counter value={r.value} format={rm} /></p>
              <p className={cn("mt-3 font-semibold", r.gap < 0 ? "text-neg" : "text-pos")}>{r.gap < 0 ? L(`Kurang ${money(-r.gap)} daripada sasaran ${money(r.target)}`, `${money(-r.gap)} short of the ${money(r.target)} target`) : L(`Lebih ${money(r.gap)} daripada sasaran ${money(r.target)}`, `${money(r.gap)} above the ${money(r.target)} target`)}</p>
              {r.gap < 0 && r.need !== null && <p className="mt-1 text-sm text-dim">{L("Untuk mencapainya, caruman bulanan yang diperlukan ialah ", "To reach it, the monthly contribution needed is ")}<button type="button" onClick={() => setGoal({ monthly: Math.min(50000, Math.ceil(r.need!)) })} className="font-semibold text-ink underline underline-offset-4">{money(Math.ceil(r.need))}</button></p>}</div>
          </div>
          <dl className="mt-7 grid grid-cols-2 gap-x-8 gap-y-5 border-t border-line pt-6 md:grid-cols-3">{([
            [L("Jumlah modal dicarum", "Total capital contributed"), money(r.paid)], [L("Anggaran pertumbuhan", "Estimated growth"), signedMoney(r.growth)], [L("Caruman bulanan diperlukan", "Required monthly contribution"), r.need === null ? "N/A" : money(Math.ceil(r.need))],
            [L("Anggaran umur capai sasaran", "Estimated age to reach target"), r.hitAge === null ? L("Tidak sebelum umur 100", "Not before age 100") : ageText(r.hitAge, L)], [L("Kuasa beli nilai hari ini", "Purchasing power in today's money"), money(r.real)], [r.gap < 0 ? L("Kekurangan dana", "Funding shortfall") : L("Lebihan dana", "Funding surplus"), money(Math.abs(r.gap))],
          ] as [string, string][]).map(([k, v]) => <div key={k}><dt className="text-sm text-dim">{k}</dt><dd className="num mt-1 text-lg font-semibold">{v}</dd></div>)}</dl>
        </Panel>
        <Panel title={L("Pertumbuhan kekayaan", "Wealth accumulation")} note={L("Tiga kadar andaian yang boleh diubah, dan satu keadaan merosot. Pulangan sebenar naik dan turun setiap tahun.", "Three assumed rates you can change, and one falling case. Real returns rise and fall every year.")}>
          <DateLines lines={lines} format={rm} axis={axis} min={0} className={cn("h-80", present && "h-[max(20rem,42dvh)]")} note={L("Hipotesis, tidak dijamin", "Hypothetical, not guaranteed")} label={L("Carta pertumbuhan kekayaan", "Wealth accumulation chart")} />
          <div className="mt-4"><Legend items={lines.map((l) => ({ name: l.name, color: l.color, dashed: l.dashed }))} /></div>
          <div className="scroll-x mt-5"><table className="w-full min-w-[34rem] text-sm"><thead><tr><th className="th">{L("Senario", "Scenario")}</th><th className="th">{L("Nilai akhir", "Final value")}</th><th className="th">{L("Pertumbuhan", "Growth")}</th><th className="th">{L("Lebihan / kekurangan", "Surplus / shortfall")}</th><th className="th">{L("Bulanan diperlukan", "Monthly needed")}</th></tr></thead><tbody>{all.map((x, i) => <tr key={i} className={cn(i === g.scenario && "font-semibold")}><td className="td">{i < 3 ? `${scenarios[i]} ${g.rates[i]}%` : `${L("Pasaran lemah", "Weak market")} ${pct(DOWN / 100, 0)}`}</td><td className="td">{money(x.value)}</td><td className="td">{signedMoney(x.growth)}</td><td className={cn("td", x.gap < 0 ? "text-neg" : "text-pos")}>{signedMoney(x.gap)}</td><td className="td">{x.need === null ? "N/A" : money(Math.ceil(x.need))}</td></tr>)}</tbody></table></div>
        </Panel>
        <Panel title={L("Garis masa pencapaian", "Milestone timeline")}><ol className="grid gap-y-5 sm:grid-cols-4">{milestones.map((m) => { const late = m.age === null || m.age > g.targetAge + 1e-6; return <li key={m.p} className="relative flex gap-4 sm:block sm:pr-4"><span aria-hidden className={cn("absolute top-2 left-2 hidden h-0.5 w-full bg-line sm:block", m.p === 1 && "sm:hidden")} /><span aria-hidden className={cn("relative mt-1 block size-4 shrink-0 rounded-full border-[3px] border-panel ring-2 sm:mt-0", late ? "bg-raised ring-field" : "bg-gold ring-gold")} /><div className="sm:mt-3"><p className="num font-semibold">{m.p * 100}% · {compact(r.target * m.p)}</p><p className="text-sm text-dim">{m.age === null ? L("Tidak sebelum umur 100", "Not before age 100") : L(`Umur ${ageText(m.age, L)}`, `Age ${ageText(m.age, L)}`)}{late && m.age !== null && L(", lewat daripada sasaran", ", later than planned")}</p></div></li>; })}</ol></Panel>
        <Waiting />
      </div>
      <Panel title={L("Rancangan anda", "Your plan")} className={cn("max-lg:order-1 lg:sticky lg:overflow-y-auto lg:overscroll-contain", present ? "lg:top-0 lg:max-h-[calc(100dvh-12rem)]" : "lg:top-28 lg:max-h-[calc(100dvh-8.5rem)]")}><div className="space-y-5">
        {g.kind === "custom" && <label className="block text-sm font-medium">{L("Nama matlamat", "Goal name")}<input className="input mt-1.5" maxLength={60} value={g.label} onChange={(e) => setGoal({ label: e.target.value })} /></label>}
        <div className="grid grid-cols-2 gap-3"><Stepper label={L("Umur sekarang", "Current age")} value={g.age} min={0} max={g.targetAge - 1} onChange={(age) => setGoal({ age })} /><Stepper label={L("Umur sasaran", "Target age")} value={g.targetAge} min={g.age + 1} max={100} onChange={(targetAge) => setGoal({ targetAge })} /></div>
        <Range label={L("Caruman bulanan", "Monthly contribution")} value={g.monthly} max={50000} curve prefix="RM" onChange={(monthly) => setGoal({ monthly })} />
        <Range label={L("Wang sedia ada", "Amount you have now")} value={g.savings} max={5000000} curve prefix="RM" onChange={(savings) => setGoal({ savings })} />
        <Range label={L("Nilai sasaran", "Target value")} value={g.target} max={10000000} curve prefix="RM" onChange={(target) => setGoal({ target })} />
        <Toggle label={L("Sasaran dalam nilai hari ini", "Target is in today's money")} note={g.todayMoney ? L(`Dilaraskan kepada ${money(r.target)} pada umur ${g.targetAge}`, `Adjusted to ${money(r.target)} at age ${g.targetAge}`) : undefined} checked={g.todayMoney} onChange={(todayMoney) => setGoal({ todayMoney })} />
        <div><p className="mb-1.5 text-sm font-medium">{L("Andaian pulangan setahun", "Assumed yearly return")}</p><Segmented<0 | 1 | 2> className="w-full" label={L("Senario", "Scenario")} value={g.scenario} onChange={(scenario) => setGoal({ scenario })} options={([0, 1, 2] as const).map((v) => ({ v, label: scenarios[v] }))} /><div className="mt-2 grid grid-cols-3 gap-2">{([0, 1, 2] as const).map((i) => <NumberInput key={i} label={`${scenarios[i]} %`} value={g.rates[i]} min={-10} max={15} dp={1} suffix="%" onChange={(v) => { const rates = [...g.rates] as Goal["rates"]; rates[i] = v; setGoal({ rates }); }} />)}</div><p className="mt-1.5 text-xs text-dim">{L("Kadar ilustrasi sahaja, bukan jaminan atau ramalan.", "Illustrative rates only, not a guarantee or forecast.")}</p></div>
        <div className="grid grid-cols-2 gap-3"><div><span className="mb-1.5 block text-sm font-medium">{L("Inflasi", "Inflation")}</span><NumberInput label={L("Inflasi", "Inflation")} value={g.inflation} max={15} dp={1} suffix="%" onChange={(inflation) => setGoal({ inflation })} /></div><div><span className="mb-1.5 block text-sm font-medium">{L("Kenaikan caruman", "Yearly increase")}</span><NumberInput label={L("Kenaikan caruman tahunan", "Yearly contribution increase")} value={g.stepUp} max={50} dp={1} suffix="%" onChange={(stepUp) => setGoal({ stepUp })} /></div></div>
      </div></Panel>
    </div>
  </div>;
}

function Ring({ value, label }: { value: number; label: string }) {
  const c = 2 * Math.PI * 52, v = Math.min(1, Math.max(0, value));
  return <div className="relative mx-auto size-52" role="img" aria-label={`${pct(value, 0, false)} ${label}`}><svg viewBox="0 0 120 120" className="size-full -rotate-90"><circle cx="60" cy="60" r="52" fill="none" stroke="var(--raised)" strokeWidth="8" /><motion.circle cx="60" cy="60" r="52" fill="none" stroke={v >= 1 ? "var(--accent)" : "var(--gold)"} strokeWidth="8" strokeLinecap="round" strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - v) }} transition={{ duration: 0.8, ease: [0.2, 0.7, 0.2, 1] }} /></svg><div className="absolute inset-0 grid place-content-center text-center"><Counter value={value} format={(x) => pct(x, 0, false)} className="figure text-4xl" /><span className="mt-1 text-sm text-dim">{label}</span></div></div>;
}

function Waiting() {
  const { session: { goal: g } } = useStore(), L = useL(), { t } = useColors(), r = goalResult(g), now = r.value;
  const rows = [0, 3, 5, 10].map((y) => { const delay = y * 12, ok = delay < r.months; const p = { ...r.plan, delay }; return { y, ok, v: ok ? finalValue(p) : null, need: ok ? requiredMonthly(p, r.target) : null }; });
  const last = rows.filter((x) => x.v).at(-1)!, lost = now - last.v!.value, unpaid = r.paid - last.v!.paid;
  return <Panel title={L("Kos menangguh", "The cost of waiting")} note={L(`Umur sasaran sama (${g.targetAge}), caruman bulanan sama (${money(g.monthly)}). Hanya tarikh mula berbeza.`, `Same target age (${g.targetAge}), same monthly contribution (${money(g.monthly)}). Only the start date changes.`)} action={<Tag tone="gold">{L("Ilustrasi", "Illustration")}</Tag>}>
    <ul className="space-y-4">{rows.map((x) => <li key={x.y} className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-x-4 gap-y-1 sm:grid-cols-[8.5rem_minmax(0,1fr)_9rem]"><span className="text-sm font-semibold">{x.y ? L(`${x.y} tahun lagi`, `${x.y} years later`) : L("Mula hari ini", "Start today")}</span>
      {x.v ? <><span className="flex h-7 items-center rounded-md bg-raised"><motion.span className="h-7 rounded-md" style={{ background: x.y ? t.muted : t.gold }} initial={{ width: 0 }} animate={{ width: `${now ? (100 * x.v.value) / now : 0}%` }} transition={{ duration: 0.7, ease: [0.2, 0.7, 0.2, 1] }} /></span><span className="col-start-2 sm:col-start-auto sm:text-right"><span className="num block font-semibold">{money(x.v.value)}</span>{x.y > 0 && <span className="num block text-xs text-dim">{signedMoney(x.v.value - now)}</span>}</span></> : <span className="text-sm text-dim">{L("Melepasi umur sasaran", "Past the target age")}</span>}</li>)}</ul>
    {last.y > 0 && lost > 0.5 && <p className="mt-6 max-w-[65ch] text-lg leading-snug">{L(`Menangguh ${last.y} tahun bermakna ${money(lost)} kurang pada umur ${g.targetAge}. Daripada jumlah itu, ${money(unpaid)} ialah caruman yang tidak dibuat dan ${money(lost - unpaid)} ialah pertumbuhan yang terlepas.`, `Waiting ${last.y} years means ${money(lost)} less at age ${g.targetAge}. Of that, ${money(unpaid)} is money not paid in and ${money(lost - unpaid)} is growth missed.`)}</p>}
    <div className="scroll-x mt-5"><table className="w-full text-sm"><thead><tr><th className="th">{L("Mula", "Start")}</th><th className="th">{L("Modal dicarum", "Paid in")}</th><th className="th">{L("Bulanan untuk capai sasaran", "Monthly to reach target")}</th></tr></thead><tbody>{rows.map((x) => <tr key={x.y}><td className="td">{x.y ? L(`${x.y} tahun lagi`, `${x.y} years later`) : L("Hari ini", "Today")}</td><td className="td">{x.v ? money(x.v.paid) : "N/A"}</td><td className="td font-semibold">{x.need === null ? "N/A" : money(Math.ceil(x.need))}</td></tr>)}</tbody></table></div>
    <Notice>{L(`Andaian: pulangan tetap ${r.plan.rate}% setahun, wang sedia ada ${money(g.savings)} terus dilabur dalam semua senario${g.stepUp ? `, caruman naik ${num(g.stepUp, 1)}% setiap tahun selepas mula` : ""}, tanpa caj jualan. Pasaran sebenar tidak sekata: bermula awal tidak menjamin hasil lebih tinggi. Ini ilustrasi, bukan sebab untuk tergesa-gesa. Ambil masa yang anda perlukan.`, `Assumes a constant ${r.plan.rate}% a year, the ${money(g.savings)} you have now stays invested in every case${g.stepUp ? `, contributions rise ${num(g.stepUp, 1)}% a year after starting` : ""}, and no sales charge. Real markets are uneven: starting early does not guarantee a higher result. This is an illustration, not a reason to rush. Take the time you need.`)}</Notice>
  </Panel>;
}
