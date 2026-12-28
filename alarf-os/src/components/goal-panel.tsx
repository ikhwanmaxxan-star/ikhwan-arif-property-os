import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { rm } from "@/lib/calc";
import { axis, short, type Goal } from "@/lib/goal";
import type { Settings } from "@/lib/types";
import { count } from "@/lib/words";
import { Amount } from "./display";
import { TargetForm } from "./target-form";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function GoalPanel({ g, s }: { g: Goal; s: Settings }) {
  const ticks = axis(g.months.map((m) => m.profit)), top = ticks.at(-1)!, low = ticks[0], span = top - low || 1, at = (n: number) => `${((n - low) * 100) / span}%`;
  const step = (year: number, label: string, Icon: typeof ChevronLeft, on: boolean) => on ? <Link href={`/?tahun=${year}`} scroll={false} aria-label={label} title={label} className="btn btn-icon"><Icon className="size-5" /></Link> : <span className="btn btn-icon opacity-30" aria-hidden><Icon className="size-5" /></span>;
  const done = g.percent !== null && g.percent >= 100;
  return (
    <section aria-label={`Profit in ${g.year}`} className="panel mb-14 p-6 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="-ml-2 flex items-center gap-1">{step(g.year - 1, "Previous year", ChevronLeft, g.year > g.first)}<h2 className="text-2xl font-semibold">Profit in {g.year}</h2>{step(g.year + 1, "Next year", ChevronRight, g.year < g.last)}</div>
        <TargetForm s={s} year={g.year} />
      </div>
      <div className="mt-7 grid gap-10 lg:grid-cols-[1fr_1.35fr] lg:gap-12">
        <div>
          <p data-testid="year-total"><Amount n={g.total} className="text-[clamp(2.25rem,10vw,3.25rem)]" /></p>
          {g.target !== null && <>
            <p className="mt-3 text-dim"><span className="num font-semibold text-ink">{Math.floor(Math.max(0, g.percent!))}%</span> of {rm(g.target)}</p>
            <div role="meter" aria-label={`Progress to the ${g.year} target`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(Math.min(100, Math.max(0, g.percent!)))} className="mt-4 h-2.5 overflow-hidden rounded-full bg-lamp/20"><span className="grow block h-full rounded-full bg-lamp" style={{ width: `${Math.min(100, Math.max(0, g.percent!))}%` }} /></div>
          </>}
          <div className="mt-5 grid gap-2 text-sm text-dim">
            {g.target === null ? <p>{g.over ? "No target was set for this year." : "Set a target to see how far you are and how many more houses to sell."}</p>
              : done ? <p className="font-medium text-good">Target reached{g.total > g.target ? `, with ${rm(g.total - g.target)} extra` : ""}.</p>
              : g.over ? <p>{rm(g.left)} short of the target.</p>
              : <p>{rm(g.left)} to go.{g.need !== null && ` About ${count(g.need, "more house", "more houses")} at your average profit of ${rm(g.average)}.`}</p>}
            {!g.over && !done && g.ahead !== 0 && <p>Your unsold projects are expected to add {rm(g.ahead)} at their target prices.</p>}
            {g.pending !== 0 && <p>{rm(g.pending)} of this has not been received yet.</p>}
          </div>
        </div>
        {!g.sold ? <p className="flex min-h-40 items-center justify-center rounded-2xl border border-line px-6 text-center text-dim">{g.over ? "No house was sold this year." : "Each month's profit shows here once a house is sold."}</p> : (
          <figure className="min-w-0">
            <figcaption className="mb-6 text-sm text-dim">Profit by the month the buyer booked</figcaption>
            <div className="flex gap-2 sm:gap-3">
              <div className="relative h-48 w-10 shrink-0" aria-hidden>{ticks.map((t) => <span key={t} className="num absolute right-0 translate-y-1/2 text-xs text-dim" style={{ bottom: at(t) }}>{short(t)}</span>)}</div>
              <div className="relative grid h-48 min-w-0 flex-1 grid-cols-12">
                {ticks.map((t) => <span key={t} aria-hidden className={`absolute inset-x-0 h-px ${t ? "bg-line" : "bg-field"}`} style={{ bottom: at(t) }} />)}
                {g.months.map((m, i) => { const x = i < 4 ? "left-0" : i > 7 ? "right-0" : "left-1/2 -translate-x-1/2"; return (
                  <div key={i} {...(m.homes.length ? { tabIndex: 0, role: "img", "aria-label": `${MONTHS[i]}: ${rm(m.profit)}, ${count(m.homes.length, "house")}` } : { "aria-hidden": true })} className="group relative h-full rounded outline-offset-2">
                    {m.homes.length > 0 && <>
                      <span className={`absolute left-1/2 w-[70%] max-w-6 -translate-x-1/2 bg-lamp group-hover:brightness-115 group-focus:brightness-115 ${m.profit < 0 ? "rounded-b" : "rounded-t"}`} style={{ bottom: at(Math.min(0, m.profit)), height: `max(2px, ${(Math.abs(m.profit) * 100) / span}%)` }} />
                      <span className={`pointer-events-none invisible absolute top-0 z-20 w-52 rounded-xl border border-line bg-[#1b211f] p-3 text-left text-sm shadow-xl group-hover:visible group-focus:visible ${x}`}><b className="num block text-base">{rm(m.profit)}</b><span className="block text-dim">{MONTHS[i]}</span>{m.homes.slice(0, 4).map((h) => <span key={h.no} className="mt-1.5 flex justify-between gap-3"><span className="truncate">{h.name}</span><span className="num shrink-0">{rm(h.profit)}</span></span>)}{m.homes.length > 4 && <span className="mt-1.5 block text-dim">and {m.homes.length - 4} more</span>}</span>
                    </>}
                  </div>); })}
              </div>
            </div>
            <div className="mt-3 ml-12 grid grid-cols-12 text-center text-xs text-dim sm:ml-13" aria-hidden>{MONTHS.map((m) => <span key={m}><span className="sm:hidden">{m[0]}</span><span className="hidden sm:inline">{m.slice(0, 3)}</span></span>)}</div>
            <details className="mt-5 text-sm"><summary className="w-fit cursor-pointer text-dim hover:text-ink">Show as a table</summary>
              <table className="mt-3 w-full"><thead><tr className="text-left text-dim"><th className="py-2 font-normal">Month</th><th className="py-2 font-normal">Houses</th><th className="py-2 text-right font-normal">Profit</th></tr></thead><tbody>{g.months.map((m, i) => m.homes.length > 0 && <tr key={i} className="border-t border-line align-top"><td className="py-2 pr-3">{MONTHS[i]}</td><td className="py-2 pr-3">{m.homes.map((h) => h.name).join(", ")}</td><td className="num py-2 text-right">{rm(m.profit)}</td></tr>)}</tbody></table>
            </details>
          </figure>
        )}
      </div>
    </section>
  );
}
