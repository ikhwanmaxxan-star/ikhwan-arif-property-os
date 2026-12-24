import Link from "next/link";
import { notFound } from "next/navigation";
import { ImageIcon, Pencil } from "lucide-react";
import { Amount, BudgetBar, Expiries, Progress, Waiting, tone } from "@/components/display";
import { BackupButton } from "@/components/backup-button";
import { SaleSteps } from "@/components/sale-steps";
import { DeleteProject, Documents, Expenses, Photos, Videos } from "@/components/project-tabs";
import { Vouchers } from "@/components/vouchers";
import { OWNER_PAY, day, daysText, daysToSell, money, pct, rm, waLink } from "@/lib/calc";
import { backupFiles } from "@/lib/backup";
import { getProject } from "@/lib/data";

export const metadata = { title: "Projek" };
const TABS = [["", "Ringkasan"], ["belanja", "Belanja"], ["voucher", "Voucher"], ["gambar", "Gambar"], ["video", "Video"], ["dokumen", "Dokumen"]] as const;

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { id } = await params, { tab = "" } = await searchParams, d = await getProject(id);
  if (!d) notFound();
  const { project: p, expenses, media, docs, vouchers } = d, m = money(p), days = daysToSell(p), signedDays = daysToSell(p, "signed"), wa = waLink(p.owner_phone), cover = (media.find((x) => x.kind === "after" && x.src) ?? media.find((x) => x.kind === "before" && x.src))?.src;
  const key = (e: (typeof expenses)[number]) => (e.category === OWNER_PAY && !e.advance ? `${OWNER_PAY} (kos tambahan)` : e.category);
  const cats = Object.entries(expenses.reduce<Record<string, number>>((a, e) => ({ ...a, [key(e)]: (a[key(e)] ?? 0) + e.amount }), {})).sort((a, b) => b[1] - a[1]);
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
      <div className="mt-5"><Expiries list={[p]} /></div>
      <dl className="panel mt-5 grid grid-cols-2 gap-x-5 gap-y-8 p-6 sm:p-8 xl:grid-cols-[repeat(4,auto)] xl:items-end xl:justify-between">
        <div className="col-span-2 xl:col-span-1"><dt className="text-sm text-dim">{m.estimate ? "Anggaran untung" : "Untung"}</dt><dd className="mt-3"><Amount n={m.profit} className="text-[clamp(2.5rem,11vw,3.25rem)]" /></dd></div>
        <div><dt className="text-sm text-dim">Jumlah modal</dt><dd className="mt-3"><Amount n={m.capital} className="text-[22px] sm:text-[26px]" /></dd></div>
        <div><dt className="text-sm text-dim">{m.estimate ? "Harga sasaran" : "Harga jual"}</dt><dd className="mt-3"><Amount n={m.price} className="text-[22px] sm:text-[26px]" /></dd></div>
        <div><dt className="text-sm text-dim">{m.estimate ? "Anggaran ROI" : "ROI"}</dt><dd className="mt-3"><span className={`figure text-[22px] sm:text-[26px] ${tone(m.roi)}`}>{pct(m.roi)}</span></dd></div>
        {m.estimate && <div className="col-span-2 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-t border-line pt-5 xl:col-span-4"><dt className="text-dim">Harga jual paling rendah tanpa rugi</dt><dd className="num text-lg font-semibold">{rm(m.floor)}</dd></div>}
      </dl>
      <Waiting p={p} /><SaleSteps p={p} />
      <nav aria-label="Bahagian projek" className="mt-6 mb-8 flex justify-between gap-3 overflow-x-auto sm:justify-start sm:gap-7 border-b border-line">{TABS.map(([k, l]) => <Link key={k} href={k ? `?tab=${k}` : `/projek/${p.id}`} scroll={false} aria-current={tab === k ? "page" : undefined} className="tab shrink-0">{l}</Link>)}</nav>
      {tab === "belanja" ? <><BudgetBar p={p} /><Expenses projectId={p.id} list={expenses} total={p.spent} /></> : tab === "voucher" ? <Vouchers projectId={p.id} expenses={expenses} list={vouchers} /> : tab === "gambar" ? <Photos projectId={p.id} list={media.filter((x) => x.kind !== "video")} /> : tab === "video" ? <Videos projectId={p.id} list={media.filter((x) => x.kind === "video")} /> : tab === "dokumen" ? <Documents projectId={p.id} list={docs} /> : (
        <div className="grid gap-8 lg:grid-cols-2">
          <section><h2 className="mb-2 text-xl font-semibold">Kiraan untung</h2>
            <dl className="divide-y divide-line">{row(m.estimate ? "Harga sasaran" : "Harga jual", rm(m.price))}{row("Tolak harga bersih owner", rm(p.deal_price))}{row("Tolak belanja", rm(m.cost))}{row(m.estimate ? "Anggaran untung" : "Untung", rm(m.profit), "font-bold")}{p.advance > 0 && row("Baki harga bersih untuk owner", rm(m.ownerDue))}</dl>
          </section>
          <section><h2 className="mb-2 text-xl font-semibold">Duit kau keluar</h2>
            <dl className="divide-y divide-line">{cats.map(([k, v]) => <div key={k}>{row(k, rm(Math.round(v * 100) / 100))}</div>)}{row("Jumlah modal", rm(m.capital), "font-bold")}</dl>
            {!cats.length && <p className="mt-2 text-sm text-dim">Belum ada belanja. <Link href="?tab=belanja" className="text-ink underline underline-offset-4">Rekod belanja pertama</Link></p>}
            {p.reno_budget && <div className="mt-6"><BudgetBar p={p} /></div>}
          </section>
          <section><h2 className="mb-2 text-xl font-semibold">Maklumat</h2>
            <dl className="divide-y divide-line">{row("Tarikh deal", day(p.deal_date))}{row("Sign mutual agreement", day(p.agreement_signed))}{row("Sign power of attorney", day(p.poa_signed))}{row("Siap renovation", day(p.ready_date))}{row("Mula iklan", day(p.listed_date))}{p.status === "Terjual" && row("Tarikh terjual", day(p.sold_date))}{p.status !== "Terjual" && <>{row("Agreement tamat", day(p.agreement_end))}{row("Power of attorney tamat", day(p.poa_end))}</>}{days !== null && row("Masa untuk terjual", daysText(days), "font-bold")}{signedDays !== null && signedDays !== days && row("Dari sign sampai terjual", daysText(signedDays))}
              {row("Owner", p.owner_name ? <>{p.owner_name}{wa && <> · <a href={wa} target="_blank" rel="noreferrer" className="underline underline-offset-4">WhatsApp</a></>}</> : "–")}{p.address && row("Alamat", p.address)}</dl>
            {p.notes && <p className="mt-3 whitespace-pre-wrap text-dim">{p.notes}</p>}
          </section>
          <section><h2 className="mb-2 text-xl font-semibold">Backup fail</h2><p className="mb-4 text-sm text-dim">Semua gambar, video, resit, dokumen, voucher dan slip projek ini, tersusun dalam folder.</p><BackupButton no={p.no} files={backupFiles(d)} /></section>
          <div><DeleteProject id={p.id} name={`Projek ${p.no}, ${p.name}`} files={[...expenses.map((e) => e.receipt_path), ...media.map((x) => x.path), ...docs.map((x) => x.path), ...vouchers.map((v) => v.slip_path)]} /></div>
        </div>
      )}
    </>
  );
}
