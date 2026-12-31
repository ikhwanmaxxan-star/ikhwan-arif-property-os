"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { pct, readRM, rm } from "@/lib/calc";
import { deal, draftLink } from "@/lib/deal";
import { Amount, tone } from "./display";
import { Choice } from "./studio-parts";
import { Field, Money } from "./ui";

const BLANK = { sale: "", reno: "", agent: "", snp: "", mutual: "", want: "", asking: "" };
type Key = keyof typeof BLANK;

export function DealCalculator() {
  const [v, setV] = useState(BLANK), [buffer, setBuffer] = useState<"0" | "10" | "20">("10"), [mode, setMode] = useState<"rm" | "roi">("rm");
  const read = (k: Key) => (v[k].trim() ? readRM(v[k]) : 0), n = (k: Key) => read(k) ?? 0, wrong = (Object.keys(BLANK) as Key[]).filter((k) => read(k) === null);
  const box = (k: Key, label: string, hint?: string) => <Field label={label} hint={wrong.includes(k) ? "Not a valid amount. Example: 250,000" : hint}><Money value={v[k]} aria-invalid={wrong.includes(k)} onChange={(e) => setV({ ...v, [k]: e.target.value })} /></Field>;
  const d = deal({ sale: n("sale"), reno: n("reno"), buffer: Number(buffer), agent: n("agent"), snp: n("snp"), mutual: n("mutual"), want: n("want"), mode });
  const ready = n("sale") > 0 && !wrong.length, asking = n("asking"), net = asking || Math.max(0, d.max), now = d.at(net), over = asking - d.max;
  const row = (k: string, x: string, c = "") => <div className="flex items-baseline justify-between gap-4 py-2.5"><dt className="text-dim">{k}</dt><dd className={`num text-right ${c}`}>{x}</dd></div>;
  return (
    <div className="grid items-start gap-8 lg:grid-cols-[1fr_1.05fr] lg:gap-12">
      <div className="grid gap-8">
        <section className="grid gap-4 sm:grid-cols-2"><h2 className="text-xl font-semibold sm:col-span-2">The sale</h2>
          {box("sale", "Expected sale price", "What finished houses nearby really sold for")}
          {mode === "rm" ? box("want", "Profit you want") : <Field label="ROI you want" hint="Profit against the money you pay out"><span className="relative block"><input className="field num pr-10!" inputMode="decimal" value={v.want} aria-invalid={wrong.includes("want")} onChange={(e) => setV({ ...v, want: e.target.value })} /><span className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-dim">%</span></span></Field>}
          <div className="sm:col-span-2"><Choice label="Set the profit as" items={[["rm", "Ringgit"], ["roi", "ROI"]]} value={mode} set={(m) => { setMode(m); setV({ ...v, want: "" }); }} /></div>
        </section>
        <section className="grid items-end gap-4 sm:grid-cols-2"><h2 className="text-xl font-semibold sm:col-span-2">Your costs</h2>
          {box("reno", "Renovation")}{box("agent", "Agent fees")}{box("snp", "Lawyer fees for the S&P")}{box("mutual", "Lawyer fees for the mutual agreement and PA")}
          <div className="sm:col-span-2"><Choice label="Extra kept for renovation surprises" items={[["0", "None"], ["10", "10%"], ["20", "20%"]]} value={buffer} set={setBuffer} /></div>
        </section>
        <section className="grid gap-4"><h2 className="text-xl font-semibold">The owner</h2>{box("asking", "Net price the owner asks for", "Leave it empty if you have not talked about the price")}</section>
      </div>

      <section aria-label="Result" aria-live="polite" className="panel p-6 sm:p-8 lg:sticky lg:top-6">
        <h2 className="text-dim">Most you should offer the owner</h2>
        {!ready ? <p className="mt-4 text-lg">{wrong.length ? "Fix the amount that is not valid to see the result." : "Enter the expected sale price to begin."}</p> : <>
          {d.max > 0 ? <p className="mt-4" data-testid="max"><Amount n={d.max} className="text-[clamp(2.5rem,11vw,4rem)]" /></p> : <p className="mt-4 text-2xl font-semibold text-bad">This deal does not work</p>}
          <p className="mt-4 text-sm text-dim">{d.max <= 0 ? `Your costs and profit come to ${rm(d.spend + d.want)}, which is not below the sale price.` : d.want > 0 ? `Leaves you ${rm(d.want)} after paying out ${rm(d.spend)}.` : "This leaves no profit. Enter the profit you want."}</p>
          {asking > 0 && d.max > 0 && <p role="status" className={`mt-5 rounded-xl bg-raised px-4 py-3 font-medium ${over > 0 ? "text-bad" : "text-good"}`}>{over > 0 ? `The owner asks for ${rm(over)} more than your limit.` : over === 0 ? "The owner's price is exactly your limit." : `The owner's price is ${rm(-over)} below your limit.`}</p>}
          <dl className="mt-6 divide-y divide-line border-t border-line">
            {row("Expected sale price", rm(n("sale")))}{row(asking ? "Less the owner's asking price" : "Less this net price", rm(net))}{row("Less renovation", rm(n("reno")))}{d.extra > 0 && row(`Less ${buffer}% for surprises`, rm(d.extra))}{n("agent") > 0 && row("Less agent fees", rm(n("agent")))}{n("snp") + n("mutual") > 0 && row("Less lawyer fees", rm(n("snp") + n("mutual")))}
            {row("Profit", rm(now.profit), `font-bold ${tone(now.profit)}`)}{row("ROI", pct(now.roi))}
          </dl>
          <h3 className="mt-7 mb-1 font-semibold">If it sells for less</h3>
          <dl className="divide-y divide-line">{[5, 10].map((x) => { const sale = Math.round(n("sale") * (100 - x)) / 100, p = d.at(net, sale).profit; return <div key={x}>{row(`${x}% less, ${rm(sale)}`, rm(p), tone(p))}</div>; })}{row("Lowest sale price without a loss", rm(now.floor))}</dl>
          {net > 0 && <Link href={draftLink({ deal_price: net, target_price: n("sale"), reno_budget: d.reno, agent_fee: n("agent"), snp_fee: n("snp"), mutual_fee: n("mutual") })} className="btn btn-main mt-7 w-full">Start a project at {rm(net)}<ArrowRight className="size-4" /></Link>}
        </>}
      </section>
    </div>
  );
}
