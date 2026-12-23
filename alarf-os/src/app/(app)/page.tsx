import Link from "next/link";
import { Plus } from "lucide-react";
import { Empty, Head, ProjectCard, tone } from "@/components/display";
import { money, pct, rm, totals } from "@/lib/calc";
import { getProjects } from "@/lib/data";

export default async function Page() {
  const list = await getProjects(), t = totals(list);
  const add = <Link href="/projek/baru" className="btn btn-main"><Plus className="size-4" />Projek baru</Link>;
  if (!list.length) return <><Head title="Dashboard" /><Empty title="Mula dengan projek pertama" text="Masukkan harga deal, kemudian rekod setiap belanja. Untung dan ROI dikira sendiri.">{add}</Empty></>;
  const open = list.filter((p) => p.status !== "Terjual"), sold = list.filter((p) => p.status === "Terjual").sort((a, b) => b.sold_date!.localeCompare(a.sold_date!));
  const top = Math.max(1, ...sold.map((p) => Math.abs(money(p).profit ?? 0)));
  const stat = (k: string, v: string, note: string) => <div className="border-t border-line pt-4"><p className="text-sm text-dim">{k}</p><p className="num mt-1 text-2xl font-bold">{v}</p><p className="mt-0.5 text-[13px] text-dim">{note}</p></div>;
  return (
    <>
      <Head title="Dashboard">{add}</Head>
      <section className="mb-10 grid gap-x-10 gap-y-6 lg:grid-cols-[1.3fr_2fr] lg:items-end">
        <div><p className="text-dim">Untung terkumpul</p><p data-testid="profit" className={`wide mt-1 text-5xl leading-none font-extrabold sm:text-6xl ${t.sold ? tone(t.profit) : ""}`}>{rm(t.profit)}</p><p className="mt-3 text-sm text-dim">Daripada {t.sold} projek yang dah terjual</p></div>
        <div className="grid gap-5 sm:grid-cols-3">
          {stat("Modal sedang jalan", rm(t.active), `${t.open} projek belum terjual`)}
          {stat("Purata ROI", pct(t.roi), "Jumlah untung ÷ jumlah modal")}
          {stat("Purata masa terjual", t.days === null ? "–" : `${t.days} hari`, "Dari iklan sampai terjual")}
        </div>
      </section>
      {open.length > 0 && <section className="mb-10"><h2 className="mb-4 text-xl font-bold">Sedang jalan</h2><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{open.map((p) => <ProjectCard key={p.id} p={p} />)}</div></section>}
      {sold.length > 0 && (
        <section><h2 className="mb-4 text-xl font-bold">Untung setiap projek terjual</h2>
          <div className="panel divide-y divide-line px-4 sm:px-5">
            {sold.map((p) => { const m = money(p); return (
              <Link key={p.id} href={`/projek/${p.id}`} title={`Modal ${rm(m.capital)}, harga jual ${rm(m.price)}`} className="group grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 py-3.5 sm:grid-cols-[14rem_1fr_7.5rem_4rem]">
                <span className="min-w-0 truncate font-medium group-hover:underline"><span className="text-dim">Projek {p.no}</span> {p.name}</span>
                <span className="order-last col-span-2 h-2.5 sm:order-none sm:col-span-1" aria-hidden><span className={`block h-full rounded-r ${(m.profit ?? 0) < 0 ? "bg-bad" : "bg-lamp"}`} style={{ width: `${Math.max(0.5, (Math.abs(m.profit ?? 0) * 100) / top)}%` }} /></span>
                <span className="num text-right font-semibold">{rm(m.profit)}</span><span className="num hidden text-right text-sm text-dim sm:block">{pct(m.roi)}</span>
              </Link>
            ); })}
          </div>
        </section>
      )}
    </>
  );
}
