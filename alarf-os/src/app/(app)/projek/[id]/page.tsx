import Link from "next/link";
import { notFound } from "next/navigation";
import { ImageIcon, Pencil } from "lucide-react";
import { Amount, Progress, tone } from "@/components/display";
import { DeleteProject, Expenses, Photos, Videos } from "@/components/project-tabs";
import { day, daysText, daysToSell, money, pct, rm, waLink } from "@/lib/calc";
import { getProject } from "@/lib/data";

export const metadata = { title: "Projek" };
const TABS = [["", "Ringkasan"], ["belanja", "Belanja"], ["gambar", "Gambar"], ["video", "Video"]] as const;

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { id } = await params, { tab = "" } = await searchParams, d = await getProject(id);
  if (!d) notFound();
  const { project: p, expenses, media } = d, m = money(p), days = daysToSell(p), wa = waLink(p.owner_phone), cover = (media.find((x) => x.kind === "after" && x.src) ?? media.find((x) => x.kind === "before" && x.src))?.src;
  const cats = Object.entries(expenses.reduce<Record<string, number>>((a, e) => ({ ...a, [e.category]: (a[e.category] ?? 0) + e.amount }), {})).sort((a, b) => b[1] - a[1]);
  const row = (k: string, v: React.ReactNode, c = "") => <div className="flex items-baseline justify-between gap-4 py-2.5"><dt className="text-dim">{k}</dt><dd className={`num text-right ${c}`}>{v}</dd></div>;
  return (
    <>
      <header className={cover ? "relative flex min-h-[27rem] flex-col justify-end overflow-hidden rounded-[24px] sm:min-h-[26rem]" : ""}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {cover && <img src={cover} alt="" className="absolute inset-0 size-full object-cover" />}
        <div className={`relative z-10 flex flex-wrap items-end justify-between gap-5 ${cover ? "shade p-5 sm:p-8" : ""}`}>
          <div className="min-w-0"><Link href="/projek" className="text-sm text-ink/80 hover:text-ink">Projek {p.no}</Link><h1 className="mt-1 text-3xl leading-tight font-semibold break-words sm:text-5xl">{p.name}</h1><p className="mt-2 mb-4 text-ink/80">{[p.area, p.property_type].filter(Boolean).join(" · ")}</p><Progress status={p.status} /></div>
          <div className="flex gap-2"><Link href={`/poster?projek=${p.id}`} className="btn btn-main"><ImageIcon className="size-4" />Buat poster</Link><Link href={`/projek/${p.id}/edit`} className="btn"><Pencil className="size-4" />Edit</Link></div>
        </div>
      </header>
      <dl className="panel mt-5 grid grid-cols-2 gap-x-5 gap-y-8 p-6 sm:p-8 xl:grid-cols-[repeat(4,auto)] xl:items-end xl:justify-between">
        <div className="col-span-2 xl:col-span-1"><dt className="text-sm text-dim">{m.estimate ? "Anggaran untung" : "Untung"}</dt><dd className="mt-3"><Amount n={m.profit} className="text-[clamp(2.5rem,11vw,3.25rem)]" /></dd></div>
        <div><dt className="text-sm text-dim">Jumlah modal</dt><dd className="mt-3"><Amount n={m.capital} className="text-[22px] sm:text-[26px]" /></dd></div>
        <div><dt className="text-sm text-dim">{m.estimate ? "Harga sasaran" : "Harga jual"}</dt><dd className="mt-3"><Amount n={m.price} className="text-[22px] sm:text-[26px]" /></dd></div>
        <div><dt className="text-sm text-dim">{m.estimate ? "Anggaran ROI" : "ROI"}</dt><dd className="mt-3"><span className={`figure text-[22px] sm:text-[26px] ${tone(m.roi)}`}>{pct(m.roi)}</span></dd></div>
      </dl>
      <nav aria-label="Bahagian projek" className="mt-6 mb-8 flex gap-7 overflow-x-auto border-b border-line">{TABS.map(([k, l]) => <Link key={k} href={k ? `?tab=${k}` : `/projek/${p.id}`} scroll={false} aria-current={tab === k ? "page" : undefined} className="tab">{l}</Link>)}</nav>
      {tab === "belanja" ? <Expenses projectId={p.id} list={expenses} total={p.spent} /> : tab === "gambar" ? <Photos projectId={p.id} list={media.filter((x) => x.kind !== "video")} /> : tab === "video" ? <Videos projectId={p.id} list={media.filter((x) => x.kind === "video")} /> : (
        <div className="grid gap-8 lg:grid-cols-2">
          <section><h2 className="mb-2 text-xl font-semibold">Pecahan modal</h2>
            <dl className="divide-y divide-line">{row("Harga deal", rm(p.deal_price))}{cats.map(([k, v]) => <div key={k}>{row(k, rm(Math.round(v * 100) / 100))}</div>)}{row("Jumlah modal", rm(m.capital), "font-bold")}</dl>
            {!cats.length && <p className="mt-2 text-sm text-dim">Belum ada belanja. <Link href="?tab=belanja" className="text-ink underline underline-offset-4">Rekod belanja pertama</Link></p>}
          </section>
          <section><h2 className="mb-2 text-xl font-semibold">Maklumat</h2>
            <dl className="divide-y divide-line">{row("Tarikh deal", day(p.deal_date))}{row("Mula iklan", day(p.listed_date))}{p.status === "Terjual" && row("Tarikh terjual", day(p.sold_date))}{days !== null && row("Masa untuk terjual", daysText(days), "font-bold")}
              {row("Owner", p.owner_name ? <>{p.owner_name}{wa && <> · <a href={wa} target="_blank" rel="noreferrer" className="underline underline-offset-4">WhatsApp</a></>}</> : "–")}{p.address && row("Alamat", p.address)}</dl>
            {p.notes && <p className="mt-3 whitespace-pre-wrap text-dim">{p.notes}</p>}
          </section>
          <div><DeleteProject id={p.id} name={`Projek ${p.no}, ${p.name}`} files={[...expenses.map((e) => e.receipt_path), ...media.map((x) => x.path)]} /></div>
        </div>
      )}
    </>
  );
}
