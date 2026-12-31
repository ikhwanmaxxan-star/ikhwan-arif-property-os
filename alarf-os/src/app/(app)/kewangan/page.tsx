import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { BackupButton } from "@/components/backup-button";
import { Amount, Empty, Head } from "@/components/display";
import { Duplicates } from "@/components/duplicates";
import { Entries, NewEntry } from "@/components/finance";
import { financeFiles } from "@/lib/backup";
import { day, rm, today } from "@/lib/calc";
import { duplicates, pairKey } from "@/lib/duplicates";
import { getCosts, getEntries, getReviews, getPayslips, getProjects, getSettings } from "@/lib/data";
import { RELIEFS, TAX, book, loans, yearOf } from "@/lib/finance";
import { count } from "@/lib/words";

export const metadata = { title: "Finance" };
export default async function Page({ searchParams }: { searchParams: Promise<{ tahun?: string; lihat?: string }> }) {
  const [costs, reviews, entries, projects, slips, s, { tahun, lihat }] = await Promise.all([getCosts(), getReviews(), getEntries(), getProjects(), getPayslips(), getSettings(), searchParams]);
  const now = yearOf(today(), s.fy_start), year = /^20\d\d$/.test(tahun ?? "") ? Number(tahun) : now, view = lihat === "cukai" || lihat === "pinjaman" ? lihat : "buku";
  const b = book(entries, projects, slips, year, s.fy_start), debts = loans(entries), lenders = debts.map((l) => l.name), files = financeFiles(b.list, year);
  const twice = duplicates(costs, entries, new Set(reviews.map((r) => pairKey(r.a, r.b))), (id) => projects.find((p) => p.id === id)?.no);
  const to = (y: number, v = view) => `/kewangan?tahun=${y}${v === "buku" ? "" : `&lihat=${v}`}`;
  const tab = (v: "buku" | "cukai" | "pinjaman", label: string) => <Link href={to(year, v)} scroll={false} aria-current={view === v ? "page" : undefined} className="chip">{label}</Link>;
  const line = (k: string, n: number, note?: string, strong?: boolean) => <div className={`flex items-baseline justify-between gap-4 py-3 ${strong ? "text-lg font-semibold" : ""}`}><dt className="min-w-0">{k}{note && <span className="block text-sm font-normal text-dim">{note}</span>}</dt><dd className="num shrink-0">{rm(n)}</dd></div>;
  return (
    <>
      <Head title="Finance"><NewEntry lenders={lenders} /></Head>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Finance views" className="-mx-1 flex gap-1 overflow-x-auto px-1"><Link href="/kewangan/tunai" className="chip">Cash flow</Link>{tab("buku", "Cash book")}{tab("cukai", "Tax deductions")}{tab("pinjaman", "Financing")}</nav>
        {view !== "pinjaman" && <div className="-ml-2 flex items-center"><Link href={to(year - 1)} scroll={false} aria-label="Previous year" className="btn btn-icon"><ChevronLeft className="size-5" /></Link><p className="text-center"><b className="block font-semibold">Year {year}</b><span className="block text-[13px] text-dim">{day(b.from)} to {day(b.to)}</span></p><Link href={to(year + 1)} scroll={false} aria-label="Next year" className="btn btn-icon"><ChevronRight className="size-5" /></Link></div>}
      </div>

      {view !== "pinjaman" && <Duplicates pairs={twice} />}
      {view === "buku" && <>
        <section className="panel mb-5 grid grid-cols-2 divide-x divide-line">{([["Money in", b.in], ["Money out", b.out]] as const).map(([k, n]) => <div key={k} className="min-w-0 px-5 py-5 sm:px-7 sm:py-6"><p className="text-sm text-dim">{k}</p><p className="mt-3"><Amount n={n} className="text-[clamp(1.35rem,6.5vw,2.25rem)]" /></p></div>)}</section>
        {b.list.length ? <Entries list={b.list} lenders={lenders} /> : <Empty title="No entries this year" text="Record the company's income, running costs and loans here. Costs of a flip house stay in that project."><NewEntry lenders={lenders} /></Empty>}
        {files.length > 0 && <section className="mt-10"><h2 className="mb-2 text-xl font-semibold">Receipts for {year}</h2><p className="mb-4 text-sm text-dim">Every receipt recorded here this year, in one ZIP for your accountant.</p><BackupButton files={files} name={`finance-${year}`} /></section>}
      </>}

      {view === "cukai" && <div className="grid items-start gap-5 lg:grid-cols-[1fr_1.15fr]">
        <section aria-label="Estimate" className="panel p-6 sm:p-8 lg:sticky lg:top-6">
          <h2 className="text-dim">{b.taxable < 0 ? "Estimated loss" : "Estimated profit to be taxed"}</h2>
          <p data-testid="taxable" className="mt-4"><Amount n={b.taxable} className="text-[clamp(2.25rem,10vw,3.25rem)]" /></p>
          <dl className="mt-6 divide-y divide-line border-t border-line">
            {line("Profit from houses sold", b.profit, `${count(b.sold, "house")}, after each project's costs`)}{line("Other income", b.income)}{line("Less salaries", -b.salaries || 0, "From payslips, with employer contributions")}{line("Less costs you can deduct", -b.deduct || 0)}
          </dl>
          <div className="mt-5 grid gap-2 text-sm text-dim">
            {b.waiting > 0 && <p>{rm(b.waiting)} spent on unsold houses is not counted here. It counts when each house is sold.</p>}
            {b.expected > 0 && <p>{rm(b.expected)} of costs still to be paid on houses sold is not taken off here. It counts once it is recorded.</p>}
            <p>This is a guide for planning, not a tax return. Your accountant decides the final figures.</p>
          </div>
        </section>
        <div className="grid gap-5">{b.costs.map((c) => (
          <section key={c.tax} aria-label={TAX[c.tax].name} className="panel p-6">
            <div className="flex items-baseline justify-between gap-4"><h2 className="text-lg font-semibold">{TAX[c.tax].name}</h2><p className="num font-semibold">{rm(c.total)}</p></div>
            <p className="mt-1 text-sm text-dim">{TAX[c.tax].text}{c.tax === "half" && c.total > 0 && ` ${rm(c.counts)} counts this year.`}{c.tax === "full" && c.counts < c.total && ` ${rm(c.counts)} counts this year, because secretary and tax filing fees stop at RM15,000.`}</p>
            <ul className="mt-4 divide-y divide-line border-t border-line">{[...c.rows].sort((x, y) => y.total - x.total).map((r) => <li key={r.name} className={`flex justify-between gap-4 py-2.5 text-[15px] ${r.total ? "" : "text-dim"}`}><span className="min-w-0">{r.name}</span><span className="num shrink-0">{r.total ? rm(r.total) : "–"}</span></li>)}</ul>
          </section>))}
          <section aria-label="Extra tax reliefs" className="panel p-6"><h2 className="text-lg font-semibold">Extra tax reliefs to ask about</h2><p className="mt-1 text-sm text-dim">These are not in the estimate. Each has its own conditions, so confirm with your accountant. Checked December 2026.</p>
            <dl className="mt-4 divide-y divide-line border-t border-line">{RELIEFS.map(([k, v]) => <div key={k} className="py-3"><dt className="font-medium">{k}</dt><dd className="mt-1 text-sm text-dim">{v}</dd></div>)}</dl></section>
        </div>
      </div>}

      {view === "pinjaman" && (debts.length ? <div className="grid gap-5 sm:grid-cols-2">{debts.map((l) => (
        <section key={l.name} aria-label={l.name} className="panel p-6 sm:p-7">
          <h2 className="text-lg font-semibold break-words">{l.name}</h2><p className="mt-4 text-sm text-dim">Still to pay back</p>
          {l.left < 0 ? <p className="mt-2 text-lamp">You have paid back {rm(-l.left)} more than the loan recorded. Add the full loan as Loan received.</p> : <p className="mt-2"><Amount n={l.left} className="text-4xl" /></p>}
          {l.borrowed > 0 && <div role="meter" aria-label={`Paid back to ${l.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.floor((l.repaid * 100) / l.borrowed))} className="mt-5 h-2.5 overflow-hidden rounded-full bg-lamp/20"><span className="grow block h-full rounded-full bg-lamp" style={{ width: `${Math.min(100, (l.repaid * 100) / l.borrowed)}%` }} /></div>}
          <dl className="mt-4 divide-y divide-line">{line("Borrowed", l.borrowed)}{line("Paid back", l.repaid)}{line("Interest or profit paid", l.interest, "This is the part you can usually deduct")}</dl>
          <p className="mt-2 text-sm text-dim">Last entry {day(l.last)}</p>
        </section>))}</div>
        : <Empty title="No financing yet" text="Record each loan as Loan received, then each instalment as Loan repayment. The balance is worked out for you."><NewEntry lenders={lenders} /></Empty>)}
    </>
  );
}
