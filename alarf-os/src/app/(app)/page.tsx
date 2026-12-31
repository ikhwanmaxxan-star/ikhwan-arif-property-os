import Link from "next/link";
import { Plus } from "lucide-react";
import { Amount, BudgetAlerts, Empty, Expiries, Head, Mark, Progress, ProjectCard } from "@/components/display";
import { GoalPanel } from "@/components/goal-panel";
import { Masthead } from "@/components/masthead";
import { money, pct, rm, today, totals, waiting } from "@/lib/calc";
import { goal } from "@/lib/goal";
import { getProjects, getSettings } from "@/lib/data";
import { count } from "@/lib/words";

export default async function Page({ searchParams }: { searchParams: Promise<{ tahun?: string }> }) {
  const [list, settings, { tahun }] = await Promise.all([getProjects(), getSettings(), searchParams]), t = totals(list);
  const now = today(), year = /^20\d\d$/.test(tahun ?? "") ? Number(tahun) : Number(now.slice(0, 4)), g = goal(list, year, settings.targets[year] ?? null, now);
  const add = <Link href="/projek/baru" className="btn btn-main"><Plus className="size-4" />New project</Link>;
  if (!list.length) return <><Masthead s={settings} /><Head title="Dashboard" /><Empty title="Start with your first project" text="Enter the owner's net price, then record each expense. Profit and ROI are worked out for you.">{add}</Empty></>;
  const open = list.filter((p) => p.status !== "Terjual" && !p.archived_at).sort((a, b) => (waiting(b)?.days ?? -1) - (waiting(a)?.days ?? -1)), sold = list.filter((p) => p.status === "Terjual").sort((a, b) => b.sold_date!.localeCompare(a.sold_date!));
  const top = Math.max(1, ...sold.map((p) => Math.abs(money(p).profit ?? 0))), hero = list.find((p) => p.cover && !p.archived_at);
  const stat = (k: string, v: React.ReactNode, note: string) => <div className="px-5 py-5 sm:px-7 sm:py-6"><p className="text-sm text-dim">{k}</p><p className="figure mt-3 text-3xl">{v}</p><p className="mt-3 text-[13px] text-dim">{note}</p></div>;
  return (
    <>
      <Masthead s={settings} />
      <Head title="Dashboard">{add}</Head>
      <Expiries list={list} named />
      <BudgetAlerts list={list} />
      <section className={`mb-5 grid gap-5 ${hero ? "lg:grid-cols-[1.15fr_1fr]" : ""}`}>
        <div className="panel flex flex-col justify-between gap-10 p-6 sm:p-8">
          <p className="text-dim">Profit received</p>
          <div><p data-testid="profit"><Amount n={t.received} className={rm(t.received).length > 9 ? "text-[clamp(2.4rem,10.5vw,3.5rem)]" : "text-[clamp(3.25rem,13vw,4rem)] xl:text-[5.25rem]"} /></p><p className="mt-5 text-sm text-dim">From {count(t.sold - t.due, "project")} paid in full</p>{t.due > 0 && <p data-testid="pending" className="mt-4 flex flex-wrap items-baseline justify-between gap-2 border-t border-line pt-4"><span className="text-sm text-dim">Not received yet, {count(t.due, "sold project")}</span><span className="num text-lg font-semibold text-lamp">{rm(t.pending)}</span></p>}</div>
        </div>
        {hero && (
          <Link href={`/projek/${hero.id}`} className="zoom relative flex aspect-[4/3] overflow-hidden rounded-[20px] lg:aspect-auto lg:min-h-80">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={hero.cover} alt="" className="absolute inset-0 size-full object-cover" />
            <span className="relative z-10 shade mt-auto w-full min-w-0 p-6"><span className="text-sm text-ink/80">Project {hero.no}</span><span className="wide mt-1 mb-3 line-clamp-2 text-2xl leading-tight font-semibold">{hero.name}</span><Progress status={hero.status} /></span>
          </Link>
        )}
      </section>
      <section className="panel mb-5 grid divide-y divide-line sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        {stat("Capital in use", <Amount n={t.active} />, `${count(t.open, "unsold project")}${t.due ? ` and ${t.due} awaiting payment` : ""}. Owners' net prices not included`)}
        {stat("Average ROI", pct(t.roi), "All sold projects, profit ÷ Al-Arf capital")}
        {stat("Average time to sell", t.days === null ? "–" : count(t.days, "day"), `From the house being finished or advertised to the booking${t.signedDays === null || t.signedDays === t.days ? "" : `. From signing the agreement: ${count(t.signedDays, "day")}`}`)}
      </section>
      <GoalPanel g={g} s={settings} />
      {open.length > 0 && <section className="mb-14"><h2 className="mb-5 text-2xl font-semibold">In progress</h2><div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{open.map((p) => <ProjectCard key={p.id} p={p} />)}</div></section>}
      {sold.length > 0 && (
        <section><h2 className="mb-5 text-2xl font-semibold">Profit from each sold project</h2>
          <div className="panel divide-y divide-line px-5 sm:px-7">
            {sold.map((p) => { const m = money(p); return (
              <Link key={p.id} href={`/projek/${p.id}`} title={`Capital ${rm(m.capital)}, sale price ${rm(m.price)}`} className="group grid grid-cols-[auto_1fr_auto] items-center gap-x-4 gap-y-3 py-4 sm:grid-cols-[auto_13rem_1fr_7.5rem_4rem]">
                <span className="flex size-12 items-center justify-center overflow-hidden rounded-xl bg-raised">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {p.cover ? <img src={p.cover} alt="" className="size-full object-cover" /> : <Mark className="w-6 opacity-60" />}
                </span>
                <span className="min-w-0"><span className="block truncate font-medium group-hover:underline group-hover:underline-offset-4">{p.name}</span><span className="text-sm text-dim">Project {p.no}{p.archived_at && " · archived"}{!p.paid_date && <span className="text-lamp"> · not received yet</span>}</span></span>
                <span className="order-last col-span-3 h-1.5 sm:order-none sm:col-span-1" aria-hidden><span className={`grow block h-full rounded-r ${(m.profit ?? 0) < 0 ? "bg-bad" : "bg-lamp"}`} style={{ width: `${Math.max(0.5, (Math.abs(m.profit ?? 0) * 100) / top)}%` }} /></span>
                <span className="num text-right font-semibold">{rm(m.profit)}</span><span className="num hidden text-right text-sm text-dim sm:block">{pct(m.roi)}</span>
              </Link>
            ); })}
          </div>
        </section>
      )}
    </>
  );
}
