import Link from "next/link";
import { AddDate, AddFile, Dates, EditCalendar, Papers, StartCalendar, type Setup } from "@/components/company";
import { Amount, Empty, Head } from "@/components/display";
import { NewEntry } from "@/components/finance";
import { day, rm, today } from "@/lib/calc";
import { calendar, expiring, type State } from "@/lib/compliance";
import { getCompany, getEntries } from "@/lib/data";
import { director, loans } from "@/lib/finance";

const ASK: [string, string][] = [
  ["Audit", "Small private companies can sometimes skip the yearly audit. The limits change with each financial year."],
  ["e-Invoice", "Whether Al-Arf must issue e-Invoices through LHDN, and from when."],
  ["Change of owner, director or address", "SSM must be told within a short time, often 14 days. Tell your secretary before the change."],
  ["Director's pay", "Whether to pay yourself a salary, a fee or a dividend. Each is taxed differently."],
];

export const metadata = { title: "Company" };
export default async function Page({ searchParams }: { searchParams: Promise<{ lihat?: string }> }) {
  const { lihat } = await searchParams, view = lihat === "fail" || lihat === "pengarah" ? lihat : "kalendar";
  const [{ company: c, files }, entries] = await Promise.all([getCompany(), view === "pengarah" ? getEntries() : []]), now = today();
  const setup: Setup = { incorporated_on: c.incorporated_on, from: c.from, fy_start: c.fy_start, cp204: c.cp204 }, all = calendar(c, now), of = (...s: State[]) => all.filter((i) => s.includes(i.state));
  const tab = (v: string, label: string) => <Link href={v === "kalendar" ? "/syarikat" : `/syarikat?lihat=${v}`} scroll={false} aria-current={view === v ? "page" : undefined} className="chip">{label}</Link>;
  const live = files.filter((f) => !f.replaced), old = files.filter((f) => f.replaced), warn = Object.fromEntries(expiring({ files: live }, now).map((f) => [f.id, f.left])), d = director(entries), lenders = loans(entries).map((l) => l.name);
  const line = (k: string, n: number) => <div className="flex items-baseline justify-between gap-4 py-3"><dt className="min-w-0">{k}</dt><dd className="num shrink-0">{n < 0 ? "−" : ""}{rm(Math.abs(n))}</dd></div>;
  return (
    <>
      <Head title="Company">{view === "fail" ? <AddFile /> : view === "pengarah" ? <NewEntry lenders={lenders} /> : <AddDate />}</Head>
      <nav aria-label="Company views" className="-mx-1 mb-6 flex gap-1 overflow-x-auto px-1">{tab("kalendar", "Calendar")}{tab("fail", "Papers")}{tab("pengarah", "Director account")}</nav>

      {view === "kalendar" && <div className="grid gap-10">
        {!c.incorporated_on && <StartCalendar s={setup} />}
        <Dates title="Late" list={of("late")} />
        <Dates title="Check with your secretary" note={`These were due in the year before you set up this calendar${c.from ? ` on ${day(c.from)}` : ""}. The app cannot know if they were done. Mark each one once your secretary or accountant confirms it.`} list={of("before")} />
        <Dates title="Due soon" list={of("soon")} />
        <Dates title="Coming up" list={of("later")} />
        {c.incorporated_on && <section aria-label="About these dates" className="panel p-6"><div className="flex flex-wrap items-start justify-between gap-4"><div className="min-w-0 flex-1 basis-72"><h2 className="text-lg font-semibold">About these dates</h2><p className="mt-1 text-sm text-dim">Worked out from the registration date, {day(c.incorporated_on)}, and your financial year. The rules were checked in December 2026 and can change. Your secretary and accountant have the final word, so change any date they give you.</p></div><EditCalendar s={setup} /></div>
          <h3 className="mt-6 font-semibold">Ask them about</h3><dl className="mt-2 divide-y divide-line border-t border-line">{ASK.map(([k, v]) => <div key={k} className="py-3"><dt className="font-medium">{k}</dt><dd className="mt-0.5 text-sm text-dim">{v}</dd></div>)}</dl></section>}
        <Dates title="Done or not needed" list={of("done", "skipped").reverse()} />
      </div>}

      {view === "fail" && <div className="grid gap-10">
        {live.length ? <Papers list={live} warn={warn} /> : <Empty title="No company papers yet" text="Keep the SSM certificate, constitution, resolutions, licences and insurance here. You are warned 60 days before one runs out."><AddFile /></Empty>}
        {old.length > 0 && <section aria-label="Older versions"><h2 className="mb-3 text-xl font-semibold">Older versions</h2><Papers list={old} warn={{}} /></section>}
      </div>}

      {view === "pengarah" && (d.rows.length ? <div className="grid items-start gap-5 lg:grid-cols-[1fr_1.15fr]">
        <section aria-label="Balance" className="panel p-6 sm:p-8">
          <h2 className="text-dim">{d.owed < 0 ? "You owe the company" : d.owed > 0 ? "The company owes you" : "Nothing is owed either way"}</h2>
          <p data-testid="owed" className="mt-4"><Amount n={Math.abs(d.owed)} className="text-[clamp(2.25rem,10vw,3.25rem)]" /></p>
          {d.owed < 0 && <p className="mt-4 text-sm text-lamp">Company money held by a director can bring extra tax and has legal limits. Pay it back, or ask your accountant how to treat it.</p>}
          <dl className="mt-6 divide-y divide-line border-t border-line">{line("Money you put in", d.putIn)}{line("Company costs you paid yourself", d.paidFor)}{line("Less paid back to you", -d.paidBack || 0)}{line("Less taken by you", -d.taken || 0)}{line("Less personal costs the company paid", -d.personal || 0)}</dl>
          <p className="mt-4 text-sm text-dim">Salary, fees and dividends are not in this account.</p>
        </section>
        <section aria-label="Entries"><ul className="panel divide-y divide-line px-4 sm:px-6">{d.rows.map((r) => <li key={r.id} className="flex items-center justify-between gap-4 py-3.5"><span className="min-w-0"><span className="block font-medium break-words">{r.name}</span><span className="block text-sm break-words text-dim">{[day(r.on), r.note].filter(Boolean).join(" · ")}</span></span><span className="num shrink-0 font-semibold">{r.amount < 0 ? "−" : "+"}{rm(Math.abs(r.amount))}</span></li>)}</ul><p className="mt-3 text-sm text-dim">Change or cancel an entry in <Link href="/kewangan" className="text-ink underline underline-offset-4">Finance</Link>.</p></section>
      </div> : <Empty title="No director entries yet" text="Keeps your own money apart from the company's. Record what you put in or take out as a Finance entry. For a company cost paid from your own pocket, choose Paid from: My own money."><NewEntry lenders={lenders} /></Empty>)}
    </>
  );
}
