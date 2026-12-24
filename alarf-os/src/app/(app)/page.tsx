import Link from "next/link";
import { Plus } from "lucide-react";
import { Amount, BudgetAlerts, Empty, Expiries, Head, Mark, Progress, ProjectCard } from "@/components/display";
import { Masthead } from "@/components/masthead";
import { money, pct, rm, totals, waiting } from "@/lib/calc";
import { getProjects, getSettings } from "@/lib/data";

export default async function Page() {
  const [list, settings] = await Promise.all([getProjects(), getSettings()]), t = totals(list);
  const add = <Link href="/projek/baru" className="btn btn-main"><Plus className="size-4" />Projek baru</Link>;
  if (!list.length) return <><Masthead s={settings} /><Head title="Dashboard" /><Empty title="Mula dengan projek pertama" text="Masukkan harga bersih owner, kemudian rekod setiap belanja. Untung dan ROI dikira sendiri.">{add}</Empty></>;
  const open = list.filter((p) => p.status !== "Terjual").sort((a, b) => (waiting(b)?.days ?? -1) - (waiting(a)?.days ?? -1)), sold = list.filter((p) => p.status === "Terjual").sort((a, b) => b.sold_date!.localeCompare(a.sold_date!));
  const top = Math.max(1, ...sold.map((p) => Math.abs(money(p).profit ?? 0))), hero = list.find((p) => p.cover);
  const stat = (k: string, v: React.ReactNode, note: string) => <div className="px-5 py-5 sm:px-7 sm:py-6"><p className="text-sm text-dim">{k}</p><p className="figure mt-3 text-3xl">{v}</p><p className="mt-3 text-[13px] text-dim">{note}</p></div>;
  return (
    <>
      <Masthead s={settings} />
      <Head title="Dashboard">{add}</Head>
      <Expiries list={list} named />
      <BudgetAlerts list={list} />
      <section className={`mb-5 grid gap-5 ${hero ? "lg:grid-cols-[1.15fr_1fr]" : ""}`}>
        <div className="panel flex flex-col justify-between gap-10 p-6 sm:p-8">
          <p className="text-dim">Untung dah terima</p>
          <div><p data-testid="profit"><Amount n={t.received} className={rm(t.received).length > 9 ? "text-[clamp(2.4rem,10.5vw,3.5rem)]" : "text-[clamp(3.25rem,13vw,4rem)] xl:text-[5.25rem]"} /></p><p className="mt-5 text-sm text-dim">Daripada {t.sold - t.due} projek yang duitnya dah masuk</p>{t.due > 0 && <p data-testid="pending" className="mt-4 flex flex-wrap items-baseline justify-between gap-2 border-t border-line pt-4"><span className="text-sm text-dim">Belum terima, {t.due} projek terjual</span><span className="num text-lg font-semibold text-lamp">{rm(t.pending)}</span></p>}</div>
        </div>
        {hero && (
          <Link href={`/projek/${hero.id}`} className="zoom relative flex aspect-[4/3] overflow-hidden rounded-[20px] lg:aspect-auto lg:min-h-80">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={hero.cover} alt="" className="absolute inset-0 size-full object-cover" />
            <span className="relative z-10 shade mt-auto w-full min-w-0 p-6"><span className="text-sm text-ink/80">Projek {hero.no}</span><span className="wide mt-1 mb-3 line-clamp-2 text-2xl leading-tight font-semibold">{hero.name}</span><Progress status={hero.status} /></span>
          </Link>
        )}
      </section>
      <section className="panel mb-14 grid divide-y divide-line sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        {stat("Modal sedang jalan", <Amount n={t.active} />, `${t.open} projek belum terjual${t.due ? ` dan ${t.due} tunggu duit masuk` : ""}. Tak termasuk harga bersih owner`)}
        {stat("Purata ROI", pct(t.roi), "Semua projek terjual, untung ÷ modal")}
        {stat("Purata masa terjual", t.days === null ? "–" : `${t.days} hari`, `Dari rumah siap atau mula iklan sampai booking${t.signedDays === null || t.signedDays === t.days ? "" : `. Dari sign agreement: ${t.signedDays} hari`}`)}
      </section>
      {open.length > 0 && <section className="mb-14"><h2 className="mb-5 text-2xl font-semibold">Sedang jalan</h2><div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{open.map((p) => <ProjectCard key={p.id} p={p} />)}</div></section>}
      {sold.length > 0 && (
        <section><h2 className="mb-5 text-2xl font-semibold">Untung setiap projek terjual</h2>
          <div className="panel divide-y divide-line px-5 sm:px-7">
            {sold.map((p) => { const m = money(p); return (
              <Link key={p.id} href={`/projek/${p.id}`} title={`Modal ${rm(m.capital)}, harga jual ${rm(m.price)}`} className="group grid grid-cols-[auto_1fr_auto] items-center gap-x-4 gap-y-3 py-4 sm:grid-cols-[auto_13rem_1fr_7.5rem_4rem]">
                <span className="flex size-12 items-center justify-center overflow-hidden rounded-xl bg-raised">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {p.cover ? <img src={p.cover} alt="" className="size-full object-cover" /> : <Mark className="w-6 opacity-60" />}
                </span>
                <span className="min-w-0"><span className="block truncate font-medium group-hover:underline group-hover:underline-offset-4">{p.name}</span><span className="text-sm text-dim">Projek {p.no}{!p.paid_date && <span className="text-lamp"> · belum terima</span>}</span></span>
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
