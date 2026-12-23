import Link from "next/link";
import { notFound } from "next/navigation";
import { ImageIcon, Pencil } from "lucide-react";
import { Progress, tone } from "@/components/display";
import { DeleteProject, Expenses, Photos, Videos } from "@/components/project-tabs";
import { day, daysText, daysToSell, money, pct, rm, waLink } from "@/lib/calc";
import { getProject } from "@/lib/data";

export const metadata = { title: "Projek" };
const TABS = [["", "Ringkasan"], ["belanja", "Belanja"], ["gambar", "Gambar"], ["video", "Video"]] as const;

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { id } = await params, { tab = "" } = await searchParams, d = await getProject(id);
  if (!d) notFound();
  const { project: p, expenses, media } = d, m = money(p), days = daysToSell(p), wa = waLink(p.owner_phone);
  const cats = Object.entries(expenses.reduce<Record<string, number>>((a, e) => ({ ...a, [e.category]: (a[e.category] ?? 0) + e.amount }), {})).sort((a, b) => b[1] - a[1]);
  const row = (k: string, v: React.ReactNode, c = "") => <div className="flex items-baseline justify-between gap-4 py-2.5"><dt className="text-dim">{k}</dt><dd className={`num text-right ${c}`}>{v}</dd></div>;
  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0"><Link href="/projek" className="text-sm text-dim hover:text-ink">Projek {p.no}</Link><h1 className="mt-1 text-2xl font-extrabold break-words sm:text-3xl">{p.name}</h1><p className="mt-1 mb-3 text-dim">{[p.area, p.property_type].filter(Boolean).join(" · ")}</p><Progress status={p.status} /></div>
        <div className="flex gap-2"><Link href={`/poster?projek=${p.id}`} className="btn"><ImageIcon className="size-4" />Buat poster</Link><Link href={`/projek/${p.id}/edit`} className="btn"><Pencil className="size-4" />Edit</Link></div>
      </div>
      <dl className="panel num mt-6 grid grid-cols-2 gap-x-5 gap-y-5 p-5 lg:grid-cols-4">
        {[["Jumlah modal", rm(m.capital), ""], [m.estimate ? "Harga sasaran" : "Harga jual", rm(m.price), ""], [m.estimate ? "Anggaran untung" : "Untung", rm(m.profit), tone(m.profit)], [m.estimate ? "Anggaran ROI" : "ROI", pct(m.roi), tone(m.roi)]].map(([k, v, c]) => <div key={k} className="min-w-0"><dt className="text-sm text-dim">{k}</dt><dd className={`mt-1 text-xl font-bold sm:text-2xl ${c}`}>{v}</dd></div>)}
      </dl>
      <nav aria-label="Bahagian projek" className="-mx-1 my-6 flex gap-1 overflow-x-auto px-1">{TABS.map(([k, l]) => <Link key={k} href={k ? `?tab=${k}` : `/projek/${p.id}`} scroll={false} aria-current={tab === k ? "page" : undefined} className="chip">{l}</Link>)}</nav>
      {tab === "belanja" ? <Expenses projectId={p.id} list={expenses} total={p.spent} /> : tab === "gambar" ? <Photos projectId={p.id} list={media.filter((x) => x.kind !== "video")} /> : tab === "video" ? <Videos projectId={p.id} list={media.filter((x) => x.kind === "video")} /> : (
        <div className="grid gap-8 lg:grid-cols-2">
          <section><h2 className="mb-2 text-lg font-bold">Pecahan modal</h2>
            <dl className="divide-y divide-line">{row("Harga deal", rm(p.deal_price))}{cats.map(([k, v]) => <div key={k}>{row(k, rm(Math.round(v * 100) / 100))}</div>)}{row("Jumlah modal", rm(m.capital), "font-bold")}</dl>
            {!cats.length && <p className="mt-2 text-sm text-dim">Belum ada belanja. <Link href="?tab=belanja" className="text-ink underline underline-offset-4">Rekod belanja pertama</Link></p>}
          </section>
          <section><h2 className="mb-2 text-lg font-bold">Maklumat</h2>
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
