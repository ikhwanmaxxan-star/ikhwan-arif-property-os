import Link from "next/link";
import { AlertTriangle, CircleAlert } from "lucide-react";
import { AddPlan, CashChart, DeleteBalance, MoneyDate, NewBalance, NOW_LINE, Periods, Plans, RulesForm, StartBalance, WhatIf } from "@/components/cash";
import { Amount, Empty, Head } from "@/components/display";
import { day, rm, sen, today } from "@/lib/calc";
import { alerts, balances, buying, cashNow, events, heldForOwners, isOpen, missingPrice, moneyDate, nextOn, noSales, outlook, past, periods, plus, recorded, running, runway, unpaid } from "@/lib/cash";
import { getCash } from "@/lib/data";
import { loans } from "@/lib/finance";
import { count } from "@/lib/words";

export const metadata = { title: "Cash flow" };
export default async function Page({ searchParams }: { searchParams: Promise<{ lihat?: string }> }) {
  const [f, { lihat }] = await Promise.all([getCash(), searchParams]), now = today(), view = lihat === "rancang" || lihat === "cuba" ? lihat : "ringkas", r = f.rules;
  const list = events(f, now), cash = cashNow(f, now), flow = balances(0, list, now), homes = f.projects.filter((p) => !p.closed_on && !p.archived_at).map(({ id, no, name }) => ({ id, no, name })), lenders = loans(f.entries).map((l) => l.name);
  const tab = (v: string, label: string) => <Link href={v === "ringkas" ? "/kewangan/tunai" : `/kewangan/tunai?lihat=${v}`} scroll={false} aria-current={view === v ? "page" : undefined} className="chip">{label}</Link>;
  const seen = recorded(f, now), plans = [...f.plans].sort((a, b) => nextOn(a).localeCompare(nextOn(b))), old = plans.filter((p) => !isOpen(p)).reverse(), live = plans.filter(isOpen);

  const summary = () => {
    if (!cash) return null;
    const held = heldForOwners(f.projects, now), free = sen(cash.amount - held), b = balances(cash.amount, list, now), o = outlook(b, r.reserve, now), slow = outlook(balances(cash.amount, noSales(list), now), r.reserve, now, 180), warn = alerts(cash, list, held, r, now), run = runway(cash.amount, list, now);
    const within = (n: number, sign: 1 | -1) => list.filter((e) => e.amount * sign > 0 && e.on <= plus(now, n)).reduce((t, e) => sen(t + Math.abs(e.amount)), 0), dated = unpaid(f.projects, now), none = missingPrice(f.projects), log = past(f);
    const fact = (k: string, v: React.ReactNode, note?: string) => <div className="py-3"><dt className="text-sm text-dim">{k}</dt><dd className="num mt-1 text-lg font-semibold">{v}</dd>{note && <dd className="text-[13px] text-dim">{note}</dd>}</div>;
    return <div className="grid gap-10">
      <div className="grid items-start gap-5 lg:grid-cols-[1fr_1.15fr]">
        <section aria-label="Cash now" className="panel p-6 sm:p-8"><h2 className="text-dim">Cash you can use now</h2><p data-testid="free" className="mt-4"><Amount n={free} className="text-[clamp(2.25rem,10vw,3.25rem)]" /></p>
          <p className="mt-3 text-sm text-dim">{day(cash.check.on_date)}: {rm(cash.check.amount)}{cash.since.length > 0 && `, then ${count(cash.since.length, "record")} since`}</p>
          <dl className="mt-5 grid grid-cols-2 gap-x-6 border-t border-line pt-2">
            {fact("In the bank and in cash", rm(cash.amount))}{fact("Belongs to house owners", rm(held))}{fact("Coming in, 90 days", rm(within(90, 1)))}{fact("Going out, 90 days", rm(within(90, -1)))}{fact("Your reserve", r.reserve ? rm(r.reserve) : "Not set")}{fact("If no money comes in", run === null ? "Over 12 months" : count(run, "day"), "how long cash lasts")}
          </dl>
          {cash.since.length > 0 && <details className="mt-3 text-sm"><summary className="w-fit text-dim hover:text-ink">Show what was recorded since</summary><ul className="mt-2 divide-y divide-line">{cash.since.map((m, i) => <li key={i} className="flex justify-between gap-4 py-2"><span className="min-w-0"><Link href={m.href} className="break-words hover:underline hover:underline-offset-4">{m.name}</Link><span className="block text-[13px] text-dim">{day(m.on)}{m.assumed && " · assumed paid on the 15th"}</span></span><span className="num shrink-0">{m.amount < 0 ? "−" : "+"}{rm(Math.abs(m.amount))}</span></li>)}</ul></details>}
        </section>
        <section aria-label="Another house" className="panel p-6 sm:p-8"><h2 className="text-xl font-semibold">Can you take on another house?</h2>
          <div className="mt-5 grid gap-5 sm:grid-cols-2">{([["If sales go as planned", o], ["If no unsold house sells for 6 months", slow]] as const).map(([k, x]) => <div key={k}><p className="text-sm text-dim">{k}</p><p className={`mt-2 text-2xl font-semibold ${x.room > 0 ? "text-good" : "text-bad"}`}>{x.room > 0 ? <span className="num">Up to {rm(x.room)}</span> : "No"}</p><p className="mt-1 text-sm text-dim">{x.shortOn ? `Cash runs out on ${day(x.shortOn)}` : `Lowest cash is ${rm(x.low)} on ${day(x.lowOn)}`}</p></div>)}</div>
          <p className="mt-6 border-t border-line pt-4 text-sm text-dim">This is the most Al-Arf could spend today and still {r.reserve ? "keep your reserve" : "stay above zero"} on every day. Plan by the smaller figure. {none.length > 0 && <span className="text-lamp">{none.map((p) => `Project ${p.no}`).join(", ")} has no target price, so its sale is not counted.</span>}</p>
          {r.reserve === 0 && <p className="mt-2 text-sm text-lamp">Set a reserve in Settings, so there is always money for the unexpected.</p>}
        </section>
      </div>
      {warn.length > 0 && <section aria-label="Warnings"><h2 className="mb-3 text-xl font-semibold">Warnings</h2><ul className="panel divide-y divide-line px-4 sm:px-6">{warn.map((a, i) => <li key={i} className="flex items-start gap-3 py-3.5">{a.level === "bad" ? <CircleAlert className="mt-0.5 size-5 shrink-0 text-bad" /> : <AlertTriangle className="mt-0.5 size-5 shrink-0 text-lamp" />}<span className="min-w-0"><span className="block font-medium break-words">{a.title}</span><span className="block text-sm text-dim">{a.note}{a.on && ` ${day(a.on)}`}</span></span></li>)}</ul></section>}
      <section aria-label="The next 12 months" className="panel p-6 sm:p-8"><h2 className="mb-4 text-xl font-semibold">The next 12 months</h2><CashChart now={now} reserve={r.reserve} lines={[{ name: "Cash", color: NOW_LINE, values: b }]} /></section>
      <Periods sets={[{ key: "week", label: "13 weeks", list: periods(cash.amount, list, now, "week") }, { key: "month", label: "12 months", list: periods(cash.amount, list, now, "month") }, { key: "day", label: "31 days", list: periods(cash.amount, list, now, "day") }]} />
      {dated.length > 0 && <section aria-label="When buyers pay"><h2 className="text-xl font-semibold">When buyers pay</h2><p className="mt-1 mb-3 max-w-2xl text-sm text-dim">These dates decide the forecast more than anything else. Change one when you know better.</p><ul className="panel divide-y divide-line px-4 sm:px-6">{dated.map((p) => { const d = moneyDate(p, r, now), name = `Project ${p.no}, ${p.name}`; return <li key={p.id} className="flex items-center justify-between gap-3 py-3"><span className="min-w-0"><span className="block font-medium break-words">{name}</span><span className={`block text-sm ${d.on < now ? "text-bad" : "text-dim"}`}>{day(d.on)} · {d.on < now ? "This date has passed" : d.guess ? "Estimated" : "Set by you"}</span></span><MoneyDate rules={r} id={p.id} name={name} {...d} on={d.on < now ? now : d.on} /></li>; })}</ul></section>}
      <section aria-label="How accurate it was"><h2 className="text-xl font-semibold">How accurate it was</h2><p className="mt-1 mb-3 max-w-2xl text-sm text-dim">Each bank balance you entered, beside what your records and the forecast made at the balance before it said for that day. A gap from your records means something was not recorded.</p>
        <ul className="panel divide-y divide-line px-4 sm:px-6">{log.map((c) => <li key={c.id} className="flex items-start justify-between gap-3 py-3.5"><span className="min-w-0"><span className="block font-medium">{day(c.on_date)} · <span className="num">{rm(c.amount)}</span></span><span className="block text-sm break-words text-dim">{c.records === null ? "The first balance" : <><span className={c.gap ? "text-lamp" : ""}>{c.gap ? `${rm(Math.abs(c.gap))} ${c.gap < 0 ? "less" : "more"} than your records` : "Matches your records"}</span>{c.off !== null && ` · ${c.off ? `${rm(Math.abs(c.off))} ${c.off < 0 ? "below" : "above"} the forecast` : "Exactly as forecast"}`}</>}{c.notes && ` · ${c.notes}`}</span></span><DeleteBalance id={c.id} what={`${day(c.on_date)}, ${rm(c.amount)}`} /></li>)}</ul></section>
      <section aria-label="What the forecast assumes" className="panel p-6"><h2 className="text-lg font-semibold">What the forecast assumes</h2><ul className="mt-3 grid list-disc gap-2 pl-5 text-sm text-dim">
        <li>Renovation takes {r.renoDays} days, finding a buyer {r.sellDays} days, and the buyer&apos;s money {r.moneyDays} days more, unless you set a date.</li><li>The owner&apos;s net price, agent fees and lawyer fees are paid on the day the buyer&apos;s money arrives.</li><li>Salaries and loan instalments repeat the last one recorded. Running costs are {rm(running(f, now))} a month.</li><li>Money that is late is counted 30 days from today, not tomorrow.</li>
        <li className="text-lamp">Company tax is not included. Ask your accountant for the amount and add it as a planned payment.</li></ul></section>
    </div>;
  };
  return (
    <>
      <Head title="Cash flow">{view === "rancang" ? <AddPlan homes={homes} lenders={lenders} /> : cash && <span className="flex flex-wrap gap-2"><RulesForm rules={r} average={running({ ...f, rules: { ...r, overhead: null } }, now)} /><NewBalance flow={flow} now={now} /></span>}</Head>
      <nav aria-label="Cash flow views" className="-mx-1 mb-6 flex gap-1 overflow-x-auto px-1">{tab("ringkas", "Forecast")}{tab("rancang", "Planned")}{tab("cuba", "What if")}<Link href="/kewangan" className="chip">Cash book</Link></nav>
      {view === "rancang" ? <div className="grid gap-10">{live.length ? <Plans list={live} seen={Object.fromEntries([...seen].map(([k, m]) => [k, { name: m.name, on: m.on }]))} homes={homes} lenders={lenders} now={now} /> : <Empty title="No planned payments" text="Add what you know is coming, such as the next payment to a contractor, rent or company tax. Salaries, loan instalments and project costs are estimated for you."><AddPlan homes={homes} lenders={lenders} /></Empty>}
        {old.length > 0 && <section aria-label="Done or cancelled"><h2 className="mb-3 text-xl font-semibold">Done or cancelled</h2><Plans list={old} seen={{}} homes={homes} lenders={lenders} now={now} /></section>}</div>
        : !cash ? <StartBalance flow={flow} now={now} /> : view === "cuba" ? <WhatIf open={cash.amount} list={list} reserve={r.reserve} now={now} usual={buying(f.projects)} /> : summary()}
    </>
  );
}
