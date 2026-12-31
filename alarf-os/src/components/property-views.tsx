import Link from "next/link";
import { FileText } from "lucide-react";
import { OWNER_PAY, day, dayNo, leftText, rm, today, waLink } from "@/lib/calc";
import { LEGAL_DOCS, history, timeline, when } from "@/lib/property";
import type { position } from "@/lib/returns";
import type { Activity, Doc, Expense, Project, SaleMoney, Task } from "@/lib/types";
import { count, en } from "@/lib/words";

type X = ReturnType<typeof position>;
export const Fact = ({ k, v, c = "" }: { k: string; v: React.ReactNode; c?: string }) => <div className="flex items-baseline justify-between gap-4 py-2.5"><dt className="shrink-0 text-dim">{k}</dt><dd className={`num min-w-0 text-right break-words ${c}`}>{v}</dd></div>;
const link = "text-ink underline underline-offset-4";

export function Acquisition({ p, x, expenses, sale }: { p: Project; x: X; expenses: Expense[]; sale: SaleMoney[] }) {
  const wa = waLink(p.owner_phone);
  const paid = [...expenses.filter((e) => e.category === OWNER_PAY && !e.voided_at).map((e) => ({ id: e.id, on: e.spent_on, amount: e.refund ? -e.amount : e.amount, note: e.advance ? "Taken off the net price" : "An extra cost, on top of the net price" })), ...sale.filter((m) => m.kind === "owner" && !m.voided_at).map((m) => ({ id: m.id, on: m.on_date, amount: m.amount, note: "Paid from the sale" }))].sort((a, b) => a.on.localeCompare(b.on));
  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <section><h2 className="mb-2 text-xl font-semibold">The deal</h2>
        <dl className="divide-y divide-line"><Fact k="Owner's net price" v={rm(p.deal_price)} c="font-bold" /><Fact k="Deal date" v={day(p.deal_date)} /><Fact k="Paid early to the owner" v={rm(p.advance)} /><Fact k="Paid to the owner from the sale" v={rm(x.settled)} /><Fact k="Still owed to the owner" v={rm(x.ownerDue)} c={x.ownerDue > 0 ? "text-lamp" : ""} /></dl>
        <p className="mt-3 text-sm text-dim">Al-Arf does not buy the house. The owner receives the net price out of the sale, and Al-Arf pays for the renovation and other costs with its own money.</p></section>
      <section><h2 className="mb-2 text-xl font-semibold">House owner</h2>
        {p.owner_name ? <dl className="divide-y divide-line"><Fact k="Name" v={p.owner_name} /><Fact k="Phone" v={p.owner_phone ? <>{p.owner_phone}{wa && <> · <a href={wa} target="_blank" rel="noreferrer" className={link}>WhatsApp</a></>}</> : "–"} /></dl> : <p className="text-dim">No owner chosen yet. <Link href={`/projek/${p.id}/edit`} className={link}>Choose the owner</Link></p>}
        <h2 className="mt-8 mb-2 text-xl font-semibold">Payments to the owner</h2>
        {paid.length ? <ul className="divide-y divide-line">{paid.map((r) => <li key={r.id} className="flex items-baseline justify-between gap-4 py-2.5"><span><span className="block">{day(r.on)}</span><span className="text-sm text-dim">{r.note}</span></span><span className="num">{rm(r.amount)}</span></li>)}</ul> : <p className="text-dim">Nothing paid yet.</p>}</section>
    </div>
  );
}

export function Legal({ p, docs }: { p: Project; docs: Doc[] }) {
  const legal = docs.filter((d) => LEGAL_DOCS.includes(d.kind)), sold = p.status === "Terjual";
  const ends = (d: string | null) => { if (!d) return "Not entered"; const left = dayNo(d) - dayNo(today()); return <>{day(d)}{!sold && <span className={`block text-sm ${left <= 30 ? "text-bad" : left <= 60 ? "text-lamp" : "text-dim"}`}>{leftText(left)}</span>}</>; };
  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <section><div className="mb-2 flex items-baseline justify-between gap-3"><h2 className="text-xl font-semibold">Agreements</h2><Link href={`/projek/${p.id}/edit`} className={`text-sm ${link}`}>Edit dates</Link></div>
        <dl className="divide-y divide-line"><Fact k="Mutual agreement signed" v={day(p.agreement_signed)} /><Fact k="Mutual agreement ends" v={ends(p.agreement_end)} /><Fact k="Power of attorney signed" v={day(p.poa_signed)} /><Fact k="Power of attorney ends" v={ends(p.poa_end)} />{sold && <><Fact k="SPA signed" v={day(p.spa_date)} /><Fact k="Buyer's loan approved" v={day(p.loan_date)} /></>}</dl>
        <h2 className="mt-8 mb-2 text-xl font-semibold">Lawyer fees</h2>
        <dl className="divide-y divide-line"><Fact k="Expected for the S&P" v={rm(p.snp_fee)} /><Fact k="Expected for the agreement and PA" v={rm(p.mutual_fee)} /><Fact k="Paid so far" v={rm(p.legal_spent)} c="font-bold" /></dl></section>
      <section><h2 className="mb-2 text-xl font-semibold">Legal documents</h2>
        <ul className="divide-y divide-line">{LEGAL_DOCS.map((k) => { const mine = legal.filter((d) => d.kind === k); return (
          <li key={k} className="flex gap-3 py-3"><FileText className={`mt-0.5 size-5 shrink-0 ${mine.length ? "text-lamp" : "text-dim"}`} aria-hidden /><div className="min-w-0 flex-1"><p className="font-medium">{en(k)}</p>{mine.length ? mine.map((d) => d.src ? <a key={d.id} href={d.src} target="_blank" rel="noreferrer" className="block truncate py-0.5 text-sm text-dim underline underline-offset-4 hover:text-ink">{d.name}</a> : <p key={d.id} className="truncate text-sm text-dim">{d.name}</p>) : <p className="text-sm text-dim">Not uploaded</p>}</div></li>); })}</ul>
        <Link href="?tab=dokumen" scroll={false} className="btn mt-4">Upload document</Link></section>
    </div>
  );
}

export function Timeline({ d }: { d: { project: Project; expenses: Expense[]; sale: SaleMoney[]; tasks: Task[] } }) {
  const list = timeline(d), next = list.findIndex((e) => e.ahead);
  if (!list.length) return <p className="panel px-5 py-10 text-center text-dim">No dates yet. <Link href={`/projek/${d.project.id}/edit`} className={link}>Enter the deal date</Link> to start the timeline.</p>;
  return (
    <section aria-label="Timeline" className="max-w-2xl"><h2 className="mb-5 text-xl font-semibold">Timeline</h2>
      <ol className="ml-1.5 border-l border-line">{list.map((e, i) => (
        <li key={i} className="relative pb-6 pl-7 last:pb-0"><span className={`absolute top-1.5 -left-[6.5px] size-3 rounded-full ${e.ahead ? "border-2 border-field bg-bg" : "bg-lamp"}`} aria-hidden />
          {i === next && <p className="mb-2 text-sm font-medium text-lamp">Coming up</p>}
          <p className="num text-sm text-dim">{day(e.on)}</p><p className="font-medium break-words">{e.title}</p>{e.note && <p className="num text-sm text-dim">{e.note}</p>}</li>))}</ol>
    </section>
  );
}

export function History({ list, more }: { list: Activity[]; more: boolean }) {
  const days = Object.entries(Object.groupBy(history(list), (e) => when(e.at).on)) as [string, ReturnType<typeof history>][];
  return (
    <section aria-label="Activity history" className="max-w-3xl"><h2 className="text-xl font-semibold">Activity history</h2>
      <p className="mt-1 mb-5 text-sm text-dim">Recorded automatically and cannot be edited. {more ? "These are the newest changes; the Excel file in Settings has them all." : "Changes made before this feature was added are not here; see the Timeline for earlier dates."}</p>
      {days.length ? days.map(([on, items]) => (
        <div key={on} className="mb-6"><h3 className="num mb-2 text-sm font-medium text-dim">{day(on)}</h3>
          <ul className="panel divide-y divide-line px-4 sm:px-6">{items.map((e) => <li key={e.id} className="flex gap-4 py-3"><span className="num w-11 shrink-0 text-sm leading-6 text-dim">{when(e.at).time}</span><div className="min-w-0"><p className="font-medium">{e.title}</p>{e.notes.map((n, i) => <p key={i} className="text-sm break-words text-dim">{n}</p>)}</div></li>)}</ul></div>
      )) : <p className="panel px-5 py-10 text-center text-dim">Nothing recorded yet. Every change from now on shows here.</p>}
    </section>
  );
}

/** Who was paid for the renovation, largest first. */
export function RenovationSpending({ list, finished }: { list: Expense[]; finished: string | null }) {
  const by = new Map<string, { n: number; sum: number }>();
  for (const e of list) { const k = e.paid_to?.trim() || "No name", x = by.get(k) ?? { n: 0, sum: 0 }; by.set(k, { n: x.n + 1, sum: Math.round((x.sum + (e.refund ? -e.amount : e.amount)) * 100) / 100 }); }
  return (
    <section className="mb-8"><h2 className="mb-2 text-xl font-semibold">Renovation spending</h2>
      <dl className="divide-y divide-line"><Fact k="Renovation finished" v={finished ? day(finished) : "Not yet"} />{[...by].sort((a, b) => b[1].sum - a[1].sum).slice(0, 8).map(([k, v]) => <div key={k} className="flex items-baseline justify-between gap-4 py-2.5"><dt className="min-w-0 break-words">{k} <span className="text-sm text-dim">· {count(v.n, "record")}</span></dt><dd className="num">{rm(v.sum)}</dd></div>)}</dl>
      {by.size > 8 && <p className="mt-2 text-sm text-dim">The 8 largest of {by.size}. <Link href="?tab=belanja" className={link}>See all expenses</Link></p>}</section>
  );
}
