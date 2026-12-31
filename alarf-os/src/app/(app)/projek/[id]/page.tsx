import Link from "next/link";
import { notFound } from "next/navigation";
import { Clapperboard, ImageIcon, Pencil } from "lucide-react";
import { Attention, QuickActions, Tasks } from "@/components/property";
import { Acquisition, Fact, History, Legal, RenovationSpending, Timeline } from "@/components/property-views";
import { Amount, BudgetBar, Progress, Waiting, tone } from "@/components/display";
import { ListingForm } from "@/components/listing-form";
import { BackupButton } from "@/components/backup-button";
import { Capital, Returns } from "@/components/returns";
import { DoneCost, SaleMoneyPanel } from "@/components/sale-money";
import { SaleSteps } from "@/components/sale-steps";
import { PutAway, Documents, Expenses, Photos, Videos } from "@/components/project-tabs";
import { TabBar } from "@/components/tab-bar";
import { Vouchers } from "@/components/vouchers";
import { OWNER_PAY, RENO, daysText, daysToSell, pct, rm, sen } from "@/lib/calc";
import { backupFiles } from "@/lib/backup";
import { HISTORY, getProject, getSettings } from "@/lib/data";
import { attention, nextStep, openTasks } from "@/lib/property";
import { PROFIT_NAME, position } from "@/lib/returns";
import { count, en } from "@/lib/words";

export const metadata = { title: "Project" };
/** Each tab, with the views inside it. The first view opens with the tab; older addresses still work. */
const TABS = [
  ["Overview", [["", "Overview"]]], ["Acquisition", [["perolehan", "Acquisition"]]], ["Financials", [["kira", "Breakdown"], ["belanja", "Expenses"]]], ["Legal", [["undang", "Legal"]]], ["Timeline", [["masa", "Timeline"]]],
  ["Renovation", [["gambar", "Photos"], ["video", "Videos"]]], ["Sales", [["jualan", "Sales"]]], ["Payments", [["voucher", "Vouchers"]]], ["Documents", [["dokumen", "Documents"]]], ["Tasks", [["tugas", "Tasks"]]], ["Activity", [["sejarah", "Activity"]]],
] as const;

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { id } = await params, { tab: asked = "" } = await searchParams, d = await getProject(id);
  if (!d) notFound();
  const [section, views] = TABS.find(([, v]) => v.some(([k]) => k === asked)) ?? TABS[0], tab = views.find(([k]) => k === asked)?.[0] ?? "", at = (k: string) => (k ? `?tab=${k}` : `/projek/${id}`);
  const { project: p, expenses, media, docs, vouchers } = d, m = position(p), plan = m.lines, profitName = PROFIT_NAME[m.stage], days = daysToSell(p), signedDays = daysToSell(p, "signed"), todo = openTasks(d.tasks).length, notes = attention({ ...d, slips: vouchers.filter((v) => !v.voided_at && v.slip_path).map((v) => v.expense_id) }, m), cover = (media.find((x) => x.kind === "after" && x.src) ?? media.find((x) => x.kind === "before" && x.src))?.src;
  const key = (e: (typeof expenses)[number]) => (e.category === OWNER_PAY && !e.advance ? `${en(OWNER_PAY)} (extra cost)` : en(e.category));
  const cats = Object.entries(expenses.filter((e) => !e.voided_at).reduce<Record<string, number>>((a, e) => ({ ...a, [key(e)]: (a[key(e)] ?? 0) + (e.refund ? -e.amount : e.amount) }), {})).sort((a, b) => b[1] - a[1]);
  const row = (k: string, v: React.ReactNode, c = "") => <div className="flex items-baseline justify-between gap-4 py-2.5"><dt className="text-dim">{k}</dt><dd className={`num text-right ${c}`}>{v}</dd></div>;
  return (
    <>
      <header className={cover ? "relative flex min-h-[27rem] flex-col justify-end overflow-hidden rounded-[24px] sm:min-h-[26rem]" : ""}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {cover && <img src={cover} alt="" className="absolute inset-0 size-full object-cover" />}
        <div className={`relative z-10 flex flex-wrap items-end justify-between gap-5 ${cover ? "shade p-5 sm:p-8" : ""}`}>
          <div className="min-w-0"><Link href="/projek" className="text-sm text-ink/80 hover:text-ink">Project {p.no}</Link><h1 className="mt-1 text-3xl leading-tight font-semibold break-words sm:text-5xl">{p.name}</h1><p className="mt-2 mb-4 text-ink/80">{[p.area, p.property_type && en(p.property_type)].filter(Boolean).join(" · ")}</p><Progress status={p.status} /></div>
          <div className="flex flex-wrap gap-2"><Link href={`/poster?projek=${p.id}`} className="btn"><ImageIcon className="size-4" />Make poster</Link><Link href={`/poster?projek=${p.id}&jenis=video`} className="btn"><Clapperboard className="size-4" />Make video</Link><Link href={`/projek/${p.id}/edit`} className="btn"><Pencil className="size-4" />Edit</Link></div>
        </div>
      </header>
      {p.archived_at && <p role="status" className="panel mt-5 px-5 py-4 text-lamp">This project is archived. Its records are kept and still count.</p>}
      <TabBar label="Project sections" items={TABS.map(([l, v]) => ({ label: l, href: at(v[0][0]), on: section === l, n: l === "Tasks" ? todo : 0 }))} />
      {views.length > 1 && <nav aria-label={`${section} views`} className="mb-6 flex gap-2">{views.map(([k, l]) => <Link key={k} href={at(k)} scroll={false} aria-current={tab === k ? "page" : undefined} className="chip">{l}</Link>)}</nav>}
      {tab === "perolehan" ? <Acquisition p={p} x={m} expenses={expenses} sale={d.sale} /> : tab === "belanja" ? <><BudgetBar p={p} /><Expenses projectId={p.id} list={expenses} total={p.spent} locked={Boolean(p.closed_on)} /></> : tab === "undang" ? <Legal p={p} docs={docs} /> : tab === "masa" ? <Timeline d={d} />
        : tab === "gambar" ? <><BudgetBar p={p} /><Photos projectId={p.id} list={media.filter((x) => x.kind !== "video")} /><div className="mt-10"><RenovationSpending finished={p.ready_date} list={expenses.filter((e) => !e.voided_at && RENO.includes(e.category))} /></div></> : tab === "video" ? <Videos projectId={p.id} list={media.filter((x) => x.kind === "video")} />
        : tab === "jualan" ? <>{m.stage !== "projected" && <div className="mb-10 *:mt-0!"><SaleMoneyPanel p={p} x={m} list={d.sale} /></div>}<ListingForm p={p} l={d.listing} media={media} phone={(await getSettings()).phone} /></> : tab === "voucher" ? <Vouchers projectId={p.id} expenses={expenses} list={vouchers} /> : tab === "dokumen" ? <Documents projectId={p.id} list={docs} />
        : tab === "tugas" ? <Tasks projectId={p.id} list={d.tasks} people={d.people} /> : tab === "sejarah" ? <History list={d.activity} more={d.activity.length >= HISTORY} /> : tab === "kira" ? (
        <div className="grid gap-8 lg:grid-cols-2">
          <Returns x={m} />
          <section><h2 className="mb-2 text-xl font-semibold">Profit calculation</h2>
            <dl className="divide-y divide-line">{row(m.estimate ? "Target price" : "Sale price", rm(m.price))}{row("Less owner's net price", rm(m.totalCost - m.cost - m.outstanding))}{row(m.outstanding > 0 ? "Less expenses so far" : "Less expenses", rm(m.cost))}{m.outstanding > 0 && row("Less outstanding costs, not paid yet", rm(m.outstanding))}{row(profitName, rm(m.profit), "font-bold")}{p.advance > 0 && row("Net price still owed to the owner", rm(m.ownerDue))}</dl>
            <p className="mt-3 text-sm text-dim">Lowest sale price without a loss: <span className="num text-ink">{rm(m.floor)}</span></p>
          </section>
          <Capital x={m} />
          <section><h2 className="mb-2 text-xl font-semibold">Money you paid out</h2>
            <dl className="divide-y divide-line">{cats.map(([k, v]) => <div key={k}>{row(k, rm(Math.round(v * 100) / 100))}</div>)}{row("Total paid out", rm(m.capital), "font-bold")}</dl>
            {!cats.length && <p className="mt-2 text-sm text-dim">No expenses yet. <Link href="?tab=belanja" className="text-ink underline underline-offset-4">Record the first expense</Link></p>}
            {plan.length > 0 && <div className="mt-8"><h2 className="mb-2 text-xl font-semibold">Expected costs</h2>
              <table className="num w-full text-right text-sm"><thead className="text-dim"><tr><th scope="col" className="py-2 text-left font-normal">Cost</th><th scope="col" className="py-2 font-normal">Expected</th><th scope="col" className="py-2 font-normal">Paid</th><th scope="col" className="py-2 font-normal">Left</th></tr></thead>
                <tbody className="divide-y divide-line border-t border-line">{plan.map((x) => <tr key={x.label}><th scope="row" className="py-2.5 pr-2 text-left font-normal">{x.label}{!p.closed_on && (x.left > 0 || p.done_costs.includes(x.key)) && <span className="block text-[13px] text-dim"><DoneCost id={p.id} cost={x.key} label={x.label} done={x.done} all={p.done_costs} /></span>}</th><td className="py-2.5 pl-2">{rm(x.plan)}</td><td className="py-2.5 pl-2">{rm(x.paid)}</td><td className="py-2.5 pl-2">{rm(x.left)}</td></tr>)}</tbody></table>
              {m.outstanding > 0 && <p className="mt-3 text-sm text-dim">{rm(m.outstanding)} is already taken off the profit above. Record it in Expenses once paid. If nothing more will be paid for a cost, press No more to pay.</p>}</div>}
          </section>
        </div>
      ) : (<>
        <QuickActions p={p} people={d.people} />
      <dl className="panel mt-5 grid grid-cols-2 gap-x-5 gap-y-8 p-6 sm:p-8 xl:grid-cols-[repeat(4,auto)] xl:items-end xl:justify-between">
        <div className="col-span-2 xl:col-span-1"><dt className="text-sm text-dim">{profitName}</dt><dd className="mt-3"><Amount n={m.profit} className="text-[clamp(2.5rem,11vw,3.25rem)]" /></dd></div>
        <div><dt className="text-sm text-dim">Capital paid so far</dt><dd className="mt-3"><Amount n={m.capital} className="text-[22px] sm:text-[26px]" /></dd></div>
        <div><dt className="text-sm text-dim">{m.estimate ? "Target price" : "Sale price"}</dt><dd className="mt-3"><Amount n={m.price} className="text-[22px] sm:text-[26px]" /></dd></div>
        <div><dt className="text-sm text-dim">{m.estimate ? "Estimated ROI" : "ROI"}</dt><dd className="mt-3"><span className={`figure text-[22px] sm:text-[26px] ${tone(m.roi)}`}>{pct(m.roi)}</span></dd></div>
        {m.estimate && <div className="col-span-2 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-t border-line pt-5 xl:col-span-4"><dt className="text-dim">Lowest sale price without a loss</dt><dd className="num text-lg font-semibold">{rm(m.floor)}</dd></div>}
      </dl>
        <Attention list={notes} />
        {(p.agreement_signed || p.poa_signed || m.capital === 0) && <Waiting p={p} />}<SaleSteps p={p} />
        <div className="mt-10 grid gap-8 lg:grid-cols-2">
          <section aria-label="Property"><h2 className="mb-2 text-xl font-semibold">Property</h2>
            <dl className="divide-y divide-line"><Fact k="Reference number" v={`Project ${p.no}`} /><Fact k="Address" v={p.address ?? "–"} /><Fact k="House type" v={p.property_type ? en(p.property_type) : "–"} /><Fact k="How it is funded" v="Owner's net price from the sale, costs by Al-Arf" /><Fact k="Owner" v={p.owner_name ?? "–"} /><Fact k="Responsible person" v={p.responsible_name ?? "You"} /><Fact k="Next step" v={nextStep(p) ?? (p.closed_on ? "Closed" : "Close the project")} c="font-semibold" /></dl>
            {p.notes && <p className="mt-3 whitespace-pre-wrap text-dim">{p.notes}</p>}</section>
          <section aria-label="Money and time"><h2 className="mb-2 text-xl font-semibold">Money and time</h2>
            <dl className="divide-y divide-line"><Fact k="Owner's net price" v={rm(p.deal_price)} /><Fact k="Total project cost" v={rm(m.totalCost)} /><Fact k="Paid out so far" v={rm(sen(m.capital + m.settled))} /><Fact k="Profit margin" v={pct(m.margin)} c={tone(m.margin)} /><Fact k="Days held" v={m.held === null ? "–" : count(m.held, "day")} /><Fact k="Holding cost per day" v={m.holdingPerDay === null ? "None recorded" : rm(m.holdingPerDay)} />{days !== null && <Fact k="Time to sell" v={daysText(days)} c="font-bold" />}{signedDays !== null && signedDays !== days && <Fact k="From signing to sale" v={daysText(signedDays)} />}</dl></section>
          <section><h2 className="mb-2 text-xl font-semibold">Back up files</h2><p className="mb-4 text-sm text-dim">Every photo, video, receipt, document, voucher and slip of this project, sorted into folders.</p><BackupButton name={`project-${p.no}`} files={backupFiles(d)} /></section>
          <PutAway id={p.id} name={`Project ${p.no}, ${p.name}`} archived={Boolean(p.archived_at)} empty={p.status !== "Terjual" && !expenses.length && !vouchers.length && !d.sale.length} files={[...media.map((x) => x.path), ...docs.map((x) => x.path)]} />
        </div>
      </>)}
    </>
  );
}
