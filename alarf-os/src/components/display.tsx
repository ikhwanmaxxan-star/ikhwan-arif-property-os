import Link from "next/link";
import { ImageOff } from "lucide-react";
import { STATUSES, daysText, daysToSell, money, pct, rm, type Status } from "@/lib/calc";
import type { Project } from "@/lib/types";

export const tone = (n: number | null) => (n === null ? "text-dim" : n < 0 ? "text-bad" : "text-good");

/** Four steps from deal to sold; the ones already passed are lit. */
export function Progress({ status }: { status: Status }) {
  const at = STATUSES.indexOf(status);
  return (
    <span className="flex items-center gap-2.5 text-[13px]">
      <span className="flex gap-1" aria-hidden>{STATUSES.map((s, i) => <span key={s} className={`h-1.5 w-4 rounded-full ${i <= at ? "bg-lamp" : "bg-line"}`} />)}</span>
      <span className="font-medium">{status}</span>
    </span>
  );
}

export function ProjectCard({ p }: { p: Project }) {
  const m = money(p), d = daysToSell(p);
  return (
    <Link href={`/projek/${p.id}`} className="panel group flex flex-col overflow-hidden transition-colors hover:bg-raised">
      <span className="relative block aspect-[16/10] bg-raised">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {p.cover ? <img src={p.cover} alt="" loading="lazy" className="size-full object-cover" /> : <span className="flex size-full items-center justify-center text-field"><ImageOff className="size-7" aria-label="Belum ada gambar" /></span>}
        <span className="absolute top-3 left-3 rounded-lg bg-bg px-2.5 py-1 text-[13px] font-semibold">Projek {p.no}</span>
      </span>
      <span className="flex flex-1 flex-col p-4">
        <span className="wide text-[17px] leading-snug font-bold break-words">{p.name}</span>
        <span className="mt-0.5 mb-3 text-sm text-dim">{[p.area, d !== null && `terjual ${d ? "dalam " : ""}${daysText(d).toLowerCase()}`].filter(Boolean).join(" · ") || " "}</span>
        <Progress status={p.status} />
        <span className="num mt-4 grid grid-cols-3 gap-2 border-t border-line pt-3 text-sm">
          <Fig k="Modal" v={rm(m.capital)} /><Fig k={m.estimate ? "Anggaran untung" : "Untung"} v={rm(m.profit)} c={tone(m.profit)} /><Fig k={m.estimate ? "Anggaran ROI" : "ROI"} v={pct(m.roi)} c={tone(m.roi)} />
        </span>
      </span>
    </Link>
  );
}
const Fig = ({ k, v, c = "" }: { k: string; v: string; c?: string }) => <span className="flex min-w-0 flex-col justify-between"><span className="text-[13px] leading-tight text-dim">{k}</span><span className={`mt-1 font-semibold ${c}`}>{v}</span></span>;

export function Head({ title, children }: { title: string; children?: React.ReactNode }) {
  return <div className="mb-6 flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-extrabold sm:text-3xl">{title}</h1>{children}</div>;
}
export function Empty({ title, text, children }: { title: string; text: string; children?: React.ReactNode }) {
  return <div className="panel px-6 py-14 text-center"><p className="wide text-lg font-bold">{title}</p><p className="mx-auto mt-1 mb-5 max-w-md text-dim">{text}</p>{children}</div>;
}
