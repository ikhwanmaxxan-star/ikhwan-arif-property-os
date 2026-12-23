import Link from "next/link";
import { CalendarClock } from "lucide-react";
import { STATUSES, day, daysText, daysToSell, expiries, leftText, money, pct, rm, type Status } from "@/lib/calc";
import type { Project } from "@/lib/types";

export const tone = (n: number | null) => (n === null ? "text-dim" : n < 0 ? "text-bad" : "text-good");

/** A headline amount: the currency steps back so the number is what is read. */
export function Amount({ n, className = "" }: { n: number | null; className?: string }) {
  if (n === null) return <span className={`figure ${className}`}>–</span>;
  return <span className={`figure ${n < 0 ? "text-bad" : ""} ${className}`}>{n < 0 && "−"}<span className="cur">RM</span>{rm(Math.abs(n)).slice(2)}</span>;
}

/** The company mark, half before and half after. Stands in for a house that has no photo yet. */
export function Mark({ className = "" }: { className?: string }) {
  return <svg viewBox="0 0 64 64" className={className} aria-hidden><path d="M8 30 32 9v46H8z" fill="#3a4240" /><path d="m32 9 24 21v25H32z" fill="#f4b94a" /></svg>;
}

/** Four steps from deal to sold; the ones already passed are lit. */
export function Progress({ status }: { status: Status }) {
  const at = STATUSES.indexOf(status);
  return (
    <span className="flex items-center gap-3 text-[13px]">
      <span className="flex gap-1" aria-hidden>{STATUSES.map((s, i) => <span key={s} className={`h-[3px] w-5 rounded-full ${i <= at ? "bg-lamp" : "bg-ink/20"}`} />)}</span>
      <span className="font-medium">{status}</span>
    </span>
  );
}

export function ProjectCard({ p }: { p: Project }) {
  const m = money(p), d = daysToSell(p);
  return (
    <Link href={`/projek/${p.id}`} className="panel zoom flex flex-col overflow-hidden">
      <span className="relative block aspect-[4/3] overflow-hidden bg-raised">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {p.cover ? <img src={p.cover} alt="" loading="lazy" className="size-full object-cover" /> : <span className="flex size-full items-center justify-center"><Mark className="w-20 opacity-60" /></span>}
        <span className="absolute top-4 left-4 rounded-full bg-bg px-3 py-1.5 text-[13px] leading-none font-medium">Projek {p.no}</span>
      </span>
      <span className="flex flex-1 flex-col p-5">
        <span className="wide text-lg leading-snug font-semibold break-words">{p.name}</span>
        <span className="mt-0.5 mb-4 text-sm text-dim">{[p.area, d !== null && `terjual ${d ? "dalam " : ""}${daysText(d).toLowerCase()}`].filter(Boolean).join(" · ") || " "}</span>
        <Progress status={p.status} />
        <span className="mt-auto flex items-end justify-between gap-3 pt-6">
          <span className="min-w-0"><span className="mb-2 block text-[13px] text-dim">{m.estimate ? "Anggaran untung" : "Untung"}</span><Amount n={m.profit} className="text-[28px]" /></span>
          <span className="num text-right text-sm"><span className={`block font-semibold ${tone(m.roi)}`}>{m.roi === null ? "" : `ROI ${pct(m.roi)}`}</span><span className="text-dim">Modal {rm(m.capital)}</span></span>
        </span>
      </span>
    </Link>
  );
}

/** Agreements about to end. Nothing is drawn when there are none. */
export function Expiries({ list, named }: { list: Project[]; named?: boolean }) {
  const items = expiries(list);
  if (!items.length) return null;
  return (
    <section aria-label="Agreement hampir tamat" className="panel mb-5 divide-y divide-line px-5 sm:px-7">
      {items.map(({ p, what, end, left }) => (
        <Link key={p.id + what} href={`/projek/${p.id}/edit`} className="group flex items-center gap-4 py-4"><CalendarClock className={`size-5 shrink-0 ${left <= 30 ? "text-bad" : "text-lamp"}`} />
          <span className="min-w-0 flex-1"><span className="block font-medium">{what} <span className={left <= 30 ? "text-bad" : "text-lamp"}>{leftText(left)}</span></span><span className="block text-sm break-words text-dim">{named && `Projek ${p.no}, ${p.name} · `}{day(end)}</span></span>
          <span className="text-sm text-dim group-hover:text-ink">Kemas kini</span></Link>
      ))}
    </section>
  );
}

export function Head({ title, children }: { title: string; children?: React.ReactNode }) {
  return <div className="mb-8 flex flex-wrap items-center justify-between gap-3"><h1 className="text-3xl font-semibold sm:text-4xl">{title}</h1>{children}</div>;
}
export function Empty({ title, text, children }: { title: string; text: string; children?: React.ReactNode }) {
  return <div className="panel flex flex-col items-center px-6 py-16 text-center"><Mark className="mb-6 w-16" /><p className="wide text-xl font-semibold">{title}</p><p className="mt-1.5 mb-6 max-w-md text-dim">{text}</p>{children}</div>;
}
