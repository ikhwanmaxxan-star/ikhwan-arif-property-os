import { ChevronDown } from "lucide-react";
import { POLICY, day, pct, rm } from "@/lib/calc";
import { PROFIT_NAME, type position } from "@/lib/returns";
import { count } from "@/lib/words";
import { tone } from "./display";

type P = ReturnType<typeof position>;
type Line = [string, string];

/** One figure that opens to show its formula and the amounts in it. Built on <details>, so it works by keyboard and screen reader. */
function Metric({ name, value, good, formula, lines, note }: { name: string; value: string; good: number | null; formula: string; lines: Line[]; note?: string }) {
  return (
    <details className="group py-1">
      <summary className="flex cursor-pointer list-none items-center gap-3 py-3 [&::-webkit-details-marker]:hidden"><span className="min-w-0 flex-1">{name}</span><span className={`num text-lg font-semibold ${tone(good)}`}>{value}</span><ChevronDown className="size-4 shrink-0 text-dim transition-transform group-open:rotate-180" aria-hidden /></summary>
      <div className="mb-3 rounded-xl bg-raised px-4 py-3 text-sm">
        <p className="font-medium">{formula}</p>
        <dl className="mt-2 divide-y divide-line">{lines.map(([k, v]) => <div key={k} className="flex justify-between gap-4 py-1.5"><dt className="text-dim">{k}</dt><dd className="num text-right">{v}</dd></div>)}</dl>
        {note && <p className="mt-2 text-dim">{note}</p>}
      </div>
    </details>
  );
}

export function Returns({ x }: { x: P }) {
  const profit: Line = [PROFIT_NAME[x.stage], rm(x.profit)], paid: Line = ["Capital paid so far", rm(x.capital)], ahead: Line = ["Costs still to pay", rm(x.outstanding)];
  const span: Line[] = x.days ? [["From", day(x.start)], [x.soFar ? "To today, money not received in full" : "To the money received", day(x.end)], ["Days", String(x.days)]] : [];
  const later = x.stage === "projected" ? "Shown once the house is sold, because the time is not known yet." : x.start ? undefined : "Needs a deal date, a signing date or an expense to count from.";
  return (
    <section aria-label="Returns" className="panel p-6 sm:p-7">
      <h2 className="text-xl font-semibold">Returns</h2>
      <p className="mt-1 text-sm text-dim">{x.stage === "projected" ? "Estimates at the target price." : x.stage === "booked" ? "The sale is booked, but the money is not all in." : x.stage === "received" ? "The sale is paid in full." : "Final figures. The project is closed."} Open a line to see how it is worked out.</p>
      <div className="mt-3 divide-y divide-line">
        <Metric name="Return on Al-Arf capital" value={pct(x.returnOnCapital)} good={x.returnOnCapital} formula="Profit ÷ Al-Arf capital × 100" lines={[profit, paid, ahead, ["Total Al-Arf capital", rm(x.capitalNeeded)]]} note="Shown as ROI in the rest of the app. The owner's net price is not capital, because it is paid out of the sale." />
        <Metric name="ROI on total project cost" value={pct(x.returnOnCost)} good={x.returnOnCost} formula="Profit ÷ total project cost × 100" lines={[profit, ["Owner's net price", rm(x.totalCost - x.cost - x.outstanding)], ["Costs paid", rm(x.cost)], ahead, ["Total project cost", rm(x.totalCost)]]} note="Money paid early to the owner is part of the net price here, so it counts once." />
        <Metric name="Profit margin" value={pct(x.margin)} good={x.margin} formula="Profit ÷ sale price × 100" lines={[profit, [x.stage === "projected" ? "Target price" : "Sale price", rm(x.price)]]} />
        <Metric name="Simple annualised return" value={pct(x.annualised)} good={x.annualised} formula={`Return on Al-Arf capital × ${POLICY.yearDays} ÷ days`} lines={[["Return on Al-Arf capital", pct(x.returnOnCapital)], ...span]} note={later ?? "Simple, not compounded. It is a way to compare projects, not a promise that the same return repeats all year."} />
        <Metric name="Average profit per month" value={rm(x.perMonth)} good={x.perMonth} formula="Profit ÷ calendar months" lines={[profit, ...span.slice(0, 2), ...(x.months ? [["Months", x.months.toFixed(2).replace(/\.?0+$/, "")] as Line] : [])]} note={later} />
      </div>
    </section>
  );
}

/** What has been paid beside what is still needed, and the smaller figures behind a project. */
export function Capital({ x }: { x: P }) {
  const row = (k: string, v: string, c = "") => <div className="flex items-baseline justify-between gap-4 py-2.5"><dt className="text-dim">{k}</dt><dd className={`num text-right ${c}`}>{v}</dd></div>;
  return (
    <section aria-label="Al-Arf capital"><h2 className="mb-2 text-xl font-semibold">Al-Arf capital</h2>
      <dl className="divide-y divide-line">{row("Paid so far", rm(x.capital))}{row("Still expected to be paid", rm(x.outstanding))}{row("Total needed", rm(x.capitalNeeded), "font-bold")}
        {x.variance !== null && row("Costs against plan", x.variance === 0 ? "On plan" : `${rm(Math.abs(x.variance))} ${x.variance > 0 ? "over" : "under"}`, x.variance > 0 ? "text-bad" : "")}
        {x.holding > 0 && row("Bills and loan interest", rm(x.holding))}{x.holdingPerDay !== null && row("Holding cost per day", rm(x.holdingPerDay))}
        {x.recoveryDays !== null && row("First expense to money received", count(x.recoveryDays, "day"))}</dl>
      {x.stage === "projected" && x.missing.length > 0 && <p className="mt-3 text-sm text-lamp">Not entered yet: {x.missing.join(", ")}. Until then the projected profit may be too high.</p>}
    </section>
  );
}
