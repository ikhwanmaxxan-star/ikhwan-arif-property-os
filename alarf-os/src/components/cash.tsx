"use client";

import Link from "next/link";
import { useState } from "react";
import { CalendarClock, Check as Tick, Landmark, Pencil, Plus, RotateCcw, SlidersHorizontal, Trash2, XCircle } from "lucide-react";
import { day, dayNo, readRM, rm, today } from "@/lib/calc";
import { SIM, balances, isOpen, nextOn, outlook, plus, simulate, type Event, type Period, type Plan, type Rules, type Sim } from "@/lib/cash";
import { axis, short } from "@/lib/goal";
import { createClient } from "@/lib/supabase/client";
import { Confirm, Dialog, Field, Money, ok, useSave } from "./ui";

const signed = (n: number) => `${n < 0 ? "−" : "+"}${rm(Math.abs(n))}`;
const amountOf = (s: string) => { const neg = /^\s*[-−(]/.test(s), n = readRM(s.replace(/[-−()]/g, "")); return n === null ? null : neg ? -n : n; };
const read = (form: HTMLFormElement) => { const f = new FormData(form); return { text: (k: string) => String(f.get(k) ?? "").trim() || null, on: (k: string) => f.get(k) === "on" }; };
export const SURE = { confirmed: "Confirmed", expected: "Expected", tentative: "Not certain", overdue: "Overdue" } as const;

// ------------------------------------------------------------ the bank balance
/** `flow` is the balance on each day from today if it were zero now, so a new balance only has to be added to it. */
function BalanceForm({ flow, now, close }: { flow: number[]; now: string; close?: () => void }) {
  const { busy, run } = useSave();
  return (
    <form className="grid gap-4" onSubmit={(ev) => {
      ev.preventDefault(); const f = read(ev.currentTarget);
      run(async () => {
        const amount = amountOf(f.text("amount") ?? ""), on = f.text("on_date")!; if (amount === null) throw new Error("The amount is not valid. Example: 45,200.50");
        if (on > today()) throw new Error("The date cannot be in the future.");
        await ok(createClient().from("cash_checks").upsert({ on_date: on, amount, notes: f.text("notes"), counted_at: new Date().toISOString(), forecast: on === now ? flow.map((n) => Math.round((n + amount) * 100) / 100) : null }, { onConflict: "user_id,on_date" }));
      }, "Balance saved", close);
    }}>
      <Field label="Money in the bank and in cash" hint="All company accounts added together, as your bank app shows now. Leave out your personal accounts"><Money name="amount" required /></Field>
      <Field label="On" hint="First record everything already paid or received that day"><input type="date" name="on_date" required max={today()} defaultValue={now} className="field" /></Field>
      <Field label="Notes"><input name="notes" maxLength={1000} className="field" /></Field>
      <button className="btn btn-main justify-self-start" disabled={busy}>{busy ? "Saving…" : "Save balance"}</button>
    </form>
  );
}
export const StartBalance = (p: { flow: number[]; now: string }) => <section aria-label="Start with your bank balance" className="panel max-w-xl p-6 sm:p-8"><h2 className="text-xl font-semibold">Start with your bank balance</h2><p className="mt-2 mb-6 text-dim">Enter it once. After that, everything you record moves the balance by itself.</p><BalanceForm {...p} /></section>;
export const NewBalance = (p: { flow: number[]; now: string }) => <Dialog title="Update the bank balance" className="btn btn-main" button={<><Landmark className="size-4" />Update balance</>}>{(close) => <BalanceForm {...p} close={close} />}</Dialog>;
export function DeleteBalance({ id, what }: { id: string; what: string }) {
  const { busy, run } = useSave();
  return <Confirm title="Delete this balance?" text={`${what}. The forecast goes back to the balance before it.`} label="Delete this balance" busy={busy} className="btn btn-icon" button={<Trash2 className="size-4" />} action={() => run(() => ok(createClient().from("cash_checks").delete().eq("id", id)), "Balance deleted")} />;
}

// ------------------------------------------------------------ the rules of the forecast
const saveRules = async (cash: Rules) => { const db = createClient(), { data } = await db.auth.getUser(); if (!data.user) throw new Error("Your session has ended. Log in again."); await ok(db.from("settings").upsert({ user_id: data.user.id, cash })); };
export function RulesForm({ rules, average }: { rules: Rules; average: number }) {
  const { busy, run } = useSave();
  return (
    <Dialog title="Forecast settings" className="btn" button={<><SlidersHorizontal className="size-4" />Settings</>}>{(close) => (
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={(ev) => {
        ev.preventDefault(); const f = read(ev.currentTarget);
        run(async () => {
          const cash = (k: string) => { const n = readRM(f.text(k) ?? "0"); if (n === null) throw new Error("One of the amounts is not valid. Example: 20,000"); return n; }, days = (k: string) => { const n = Number(f.text(k)); if (!Number.isInteger(n) || n < 0 || n > 730) throw new Error("Days must be a whole number from 0 to 730."); return n; };
          await saveRules({ ...rules, reserve: cash("reserve"), big: cash("big"), overhead: f.text("overhead") ? cash("overhead") : null, renoDays: days("renoDays"), sellDays: days("sellDays"), moneyDays: days("moneyDays") });
        }, "Settings saved", close);
      }}>
        <Field label="Reserve to always keep" hint="You are warned before cash drops below it"><Money name="reserve" defaultValue={rules.reserve || ""} /></Field>
        <Field label="Warn about payments of at least" hint="When one falls due within 30 days"><Money name="big" defaultValue={rules.big} /></Field>
        <Field label="Running costs in a month" hint={`Leave empty to use the average in Finance, now ${rm(average)}. Leave out salaries and loans`} className="sm:col-span-2"><Money name="overhead" defaultValue={rules.overhead ?? ""} /></Field>
        <Field label="Days to renovate" hint="From signing the agreement"><input name="renoDays" type="number" min={0} max={730} required defaultValue={rules.renoDays} className="field num" /></Field>
        <Field label="Days to find a buyer" hint="From when the house is ready"><input name="sellDays" type="number" min={0} max={730} required defaultValue={rules.sellDays} className="field num" /></Field>
        <Field label="Days for the buyer's money to arrive" hint="From the booking, through SPA and loan" className="sm:col-span-2"><input name="moneyDays" type="number" min={0} max={730} required defaultValue={rules.moneyDays} className="field num" /></Field>
        <button className="btn btn-main sm:col-span-2" disabled={busy}>{busy ? "Saving…" : "Save settings"}</button>
      </form>)}</Dialog>
  );
}
export function MoneyDate({ rules, id, name, on, guess }: { rules: Rules; id: string; name: string; on: string; guess: boolean }) {
  const { busy, run } = useSave(), { [id]: _, ...rest } = rules.dates; void _;
  return (
    <Dialog title="When will the buyer's money arrive?" label={`Change the date for ${name}`} className="btn btn-icon" button={<Pencil className="size-4" />}>{(close) => (
      <form className="grid gap-4" onSubmit={(ev) => { ev.preventDefault(); const d = read(ev.currentTarget).text("on")!; run(async () => { if (d < today()) throw new Error("Choose today or a later date."); await saveRules({ ...rules, dates: { ...rest, [id]: d } }); }, "Date saved", close); }}>
        <p className="text-dim">{name}</p><Field label="Expected on"><input type="date" name="on" required min={today()} defaultValue={on} className="field" /></Field>
        <div className="flex flex-wrap gap-2"><button className="btn btn-main" disabled={busy}>Save date</button>{!guess && <button type="button" className="btn" disabled={busy} onClick={() => run(() => saveRules({ ...rules, dates: rest }), "The date is estimated again", close)}><RotateCcw className="size-4" />Estimate it for me</button>}</div>
      </form>)}</Dialog>
  );
}

// ------------------------------------------------------------ the chart
type Line = { name: string; color: string; values: number[] };
export const NOW_LINE = "#c98500", SIM_LINE = "#3987e5";
/** Cash at the end of each day for a year. Straight steps, because money moves on a day and not between days. */
export function CashChart({ lines, reserve, now }: { lines: Line[]; reserve: number; now: string }) {
  const [at, setAt] = useState<number | null>(null), last = lines[0].values.length - 1, ticks = axis([...lines.flatMap((l) => [Math.min(...l.values), Math.max(...l.values)]), reserve]), top = ticks.at(-1)!, low = ticks[0], span = top - low || 1;
  const y = (n: number) => 100 - ((n - low) * 100) / span, x = (i: number) => (i * 100) / last, path = (v: number[]) => v.reduce((d, n, i) => (i === 0 ? `M0 ${y(n)}` : n === v[i - 1] && i < last ? d : `${d}H${x(i)}V${y(n)}`), "");
  const months = Array.from({ length: 12 }, (_, k) => { const [yy, m] = now.split("-").map(Number); return new Date(Date.UTC(yy, m + k, 1)).toISOString().slice(0, 10); }).filter((d) => dayNo(d) - dayNo(now) <= last);
  const move = (e: React.PointerEvent<HTMLElement>) => { const b = e.currentTarget.getBoundingClientRect(); setAt(Math.max(0, Math.min(last, Math.round(((e.clientX - b.left) / b.width) * last)))); };
  return (
    <figure className="min-w-0">
      <figcaption className="mb-5 flex flex-wrap gap-x-5 gap-y-1 text-sm text-dim">{lines.length > 1 ? lines.map((l) => <span key={l.name} className="flex items-center gap-2"><span className="h-0.5 w-5 rounded" style={{ background: l.color }} />{l.name}</span>) : <span>Cash at the end of each day</span>}{reserve > 0 && <span className="flex items-center gap-2"><span className="w-5 border-t border-dashed border-ink/60" />Your reserve</span>}</figcaption>
      <div className="flex gap-3">
        <div className="relative h-56 w-11 shrink-0" aria-hidden>{ticks.map((t) => <span key={t} className="num absolute right-0 -translate-y-1/2 text-xs text-dim" style={{ top: `${y(t)}%` }}>{short(t)}</span>)}</div>
        <div role="slider" tabIndex={0} aria-label="Cash on a day" aria-valuemin={0} aria-valuemax={last} aria-valuenow={at ?? 0} aria-valuetext={`${day(plus(now, at ?? 0))}: ${lines.map((l) => `${l.name} ${rm(l.values[at ?? 0])}`).join(", ")}`} className="relative h-56 min-w-0 flex-1 touch-pan-y outline-offset-4" onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)}
          onKeyDown={(e) => { const s = { ArrowRight: 7, ArrowUp: 7, ArrowLeft: -7, ArrowDown: -7 }[e.key]; if (s) { e.preventDefault(); setAt((n) => Math.max(0, Math.min(last, (n ?? 0) + s))); } }}>
          {ticks.map((t) => <span key={t} aria-hidden className={`absolute inset-x-0 h-px ${t ? "bg-line" : "bg-field"}`} style={{ top: `${y(t)}%` }} />)}
          {reserve > 0 && <span aria-hidden className="absolute inset-x-0 border-t border-dashed border-ink/60" style={{ top: `${y(reserve)}%` }} />}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible" aria-hidden>{lines.map((l) => <path key={l.name} d={path(l.values)} fill="none" stroke={l.color} strokeWidth={2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />)}</svg>
          {at !== null && <><span aria-hidden className="pointer-events-none absolute inset-y-0 w-px bg-ink/50" style={{ left: `${x(at)}%` }} />{lines.map((l) => <span key={l.name} aria-hidden className="pointer-events-none absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-[#1b211f]" style={{ left: `${x(at)}%`, top: `${y(l.values[at])}%`, background: l.color }} />)}
            <span className={`pointer-events-none absolute top-0 z-20 w-44 rounded-xl border border-line bg-[#1b211f] p-3 text-sm shadow-xl ${at > last / 2 ? "left-0" : "right-0"}`}><span className="block text-dim">{day(plus(now, at))}</span>{lines.map((l) => <span key={l.name} className="mt-1 block">{lines.length > 1 && <span className="flex items-center gap-1.5 text-[13px] text-dim"><span className="h-0.5 w-3" style={{ background: l.color }} />{l.name}</span>}<b className="num">{rm(l.values[at])}</b></span>)}</span></>}
        </div>
      </div>
      <div className="relative mt-3 ml-14 h-4 text-xs text-dim" aria-hidden>{months.map((m, i) => <span key={m} className={`absolute -translate-x-1/2 ${i % 3 ? "hidden sm:inline" : ""}`} style={{ left: `${x(dayNo(m) - dayNo(now))}%` }}>{new Date(`${m}T00:00:00Z`).toLocaleString("en", { month: "short", timeZone: "UTC" })}</span>)}</div>
    </figure>
  );
}

// ------------------------------------------------------------ the forecast, period by period
const EventRow = ({ e }: { e: Event }) => (
  <li className="flex items-start justify-between gap-4 py-2.5"><span className="min-w-0"><Link href={e.href} className="font-medium break-words hover:underline hover:underline-offset-4">{e.name}</Link><span className="block text-[13px] break-words text-dim"><span className={e.certainty === "overdue" ? "text-bad" : ""}>{SURE[e.certainty]}</span>{` · ${e.was ? `was due ${day(e.was)}, counted on ${day(e.on)}` : day(e.on)}`}{e.note && ` · ${e.note}`}</span></span><span className="num shrink-0">{signed(e.amount)}</span></li>
);
export function Periods({ sets }: { sets: { key: string; label: string; list: Period[] }[] }) {
  const [by, setBy] = useState(sets[0].key), list = sets.find((s) => s.key === by)!.list, name = (p: Period) => (by === "month" ? new Date(`${p.from}T00:00:00Z`).toLocaleString("en", { month: "long", year: "numeric", timeZone: "UTC" }) : by === "week" ? `${day(p.from)} to ${day(p.to)}` : day(p.from));
  return (
    <section aria-label="Forecast by period"><div className="mb-3 flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-semibold">Money in and out</h2><div role="group" aria-label="Show by" className="flex gap-1">{sets.map((s) => <button key={s.key} type="button" aria-pressed={by === s.key} onClick={() => setBy(s.key)} className="chip">{s.label}</button>)}</div></div>
      <div className="panel divide-y divide-line px-4 sm:px-6">{list.map((p) => (
        <details key={by + p.from} className="group"><summary className="grid min-h-14 list-none grid-cols-[1fr_auto] items-center gap-x-4 py-3 [&::-webkit-details-marker]:hidden sm:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <span className="min-w-0"><span className="block font-medium">{name(p)}</span><span className="block text-[13px] text-dim">{p.list.length ? `${p.list.length} ${p.list.length === 1 ? "payment" : "payments"}` : "Nothing expected"}</span></span>
          <span className="num hidden text-right text-sm text-dim sm:block">{p.in ? `+${rm(p.in)}` : "–"}</span><span className="num hidden text-right text-sm text-dim sm:block">{p.out ? `−${rm(p.out)}` : "–"}</span>
          <span className={`num text-right font-semibold ${p.close < 0 ? "text-bad" : ""}`}>{rm(p.close)}{(p.in > 0 || p.out > 0) && <span className="block text-[13px] font-normal text-dim sm:hidden">{signed(p.in - p.out)}</span>}</span></summary>
          <div className="pb-4"><dl className="grid grid-cols-2 gap-x-6 gap-y-2 rounded-xl bg-raised/50 p-4 text-sm sm:grid-cols-4">{([["Opening", rm(p.open)], ["In", rm(p.in)], ["Out", rm(p.out)], ["Closing", rm(p.close)]]).map(([k, v]) => <div key={k}><dt className="text-dim">{k}</dt><dd className="num mt-0.5 font-medium">{v}</dd></div>)}</dl>{p.list.length > 0 && <ul className="mt-2 divide-y divide-line">{p.list.map((e, i) => <EventRow key={i} e={e} />)}</ul>}</div>
        </details>))}</div>
    </section>
  );
}

// ------------------------------------------------------------ payments the owner knows are coming
export type HouseName = { id: string; no: number; name: string };
const KINDS: [string, string][] = [["other-out", "Company payment"], ["cost", "Project cost"], ["owner", "Payment to a house owner"], ["loan", "Loan instalment"], ["sale", "Money from a buyer"], ["other-in", "Other money coming in"]];
function PlanForm({ p, homes, lenders, close }: { p?: Plan; homes: HouseName[]; lenders: string[]; close: () => void }) {
  const { busy, run } = useSave(), [kind, setKind] = useState(p ? (p.kind === "other" ? `other-${p.flow}` : p.kind) : "other-out"), [monthly, setMonthly] = useState(p?.monthly ?? false), home = ["cost", "owner", "sale"].includes(kind);
  return (
    <form className="grid gap-4 sm:grid-cols-2" onSubmit={(ev) => {
      ev.preventDefault(); const f = read(ev.currentTarget);
      run(async () => {
        const amount = readRM(f.text("amount") ?? ""); if (!amount) throw new Error("The amount is not valid. Example: 1,250.50"); if (!f.text("title")) throw new Error("Write what it is for.");
        const start = f.text("start_on")!, until = monthly ? f.text("until") : null; if (until && until < start) throw new Error("The last date cannot be before the first.");
        const k = kind.startsWith("other") ? "other" : kind, moved = !p || start !== nextOn(p) || monthly !== p.monthly;
        const row = { kind: k, flow: kind === "sale" || kind === "other-in" ? "in" : "out", title: f.text("title"), amount, monthly, until, certainty: f.text("certainty"), project_id: home ? f.text("project_id") : null, party: k === "loan" ? f.text("party") : null, notes: f.text("notes"), ...(moved ? { start_on: start, times_done: 0 } : {}) }, db = createClient();
        await ok(p ? db.from("cash_plans").update(row).eq("id", p.id) : db.from("cash_plans").insert(row));
      }, p ? "Plan updated" : "Plan added", close);
    }}>
      <Field label="Type" className="sm:col-span-2" hint={{ cost: "Taken off that project's expected costs, so it is not counted twice", owner: "Taken off what the owner is still owed", sale: "Taken off what the buyer still has to pay", loan: "Replaces the instalments estimated for this lender", "other-out": "Rent, tax, insurance and other company costs. Salaries are already estimated from Staff" }[kind]}><select value={kind} onChange={(e) => setKind(e.target.value)} className="field">{KINDS.filter(([k]) => homes.length || !["cost", "owner", "sale"].includes(k)).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></Field>
      {home && <Field label="Project" className="sm:col-span-2"><select name="project_id" required defaultValue={p?.project_id ?? ""} className="field"><option value="">Choose a project</option>{homes.map((h) => <option key={h.id} value={h.id}>Project {h.no}, {h.name}</option>)}</select></Field>}
      {kind === "loan" && <Field label="Bank or lender" hint="Use the same name as in Finance" className="sm:col-span-2"><input name="party" required maxLength={160} list="plan-lenders" defaultValue={p?.party ?? ""} className="field" /></Field>}<datalist id="plan-lenders">{lenders.map((l) => <option key={l} value={l} />)}</datalist>
      <Field label="What it is for" className="sm:col-span-2"><input name="title" required maxLength={160} defaultValue={p?.title} placeholder="Example: Second payment to the contractor" className="field" /></Field>
      <Field label="Amount"><Money name="amount" required defaultValue={p?.amount} /></Field>
      <Field label={monthly ? "Next date" : "Date"}><input type="date" name="start_on" required defaultValue={p ? nextOn(p) : ""} className="field" /></Field>
      <Field label="How sure is it?"><select name="certainty" defaultValue={p?.certainty ?? "expected"} className="field"><option value="confirmed">Confirmed</option><option value="expected">Expected</option><option value="tentative">Not certain</option></select></Field>
      <Field label="Repeats"><select value={monthly ? "m" : "1"} onChange={(e) => setMonthly(e.target.value === "m")} className="field"><option value="1">Once</option><option value="m">Every month</option></select></Field>
      {monthly && <Field label="Last date" hint="Leave empty if it does not end" className="sm:col-span-2"><input type="date" name="until" defaultValue={p?.until ?? ""} className="field" /></Field>}
      <Field label="Notes" className="sm:col-span-2"><input name="notes" maxLength={1000} defaultValue={p?.notes ?? ""} className="field" /></Field>
      <button className="btn btn-main sm:col-span-2" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
    </form>
  );
}
export const AddPlan = (p: { homes: HouseName[]; lenders: string[] }) => <Dialog title="Plan a payment" className="btn btn-main" button={<><Plus className="size-4" />Plan a payment</>}>{(close) => <PlanForm {...p} close={close} />}</Dialog>;

export function Plans({ list, seen, homes, lenders, now }: { list: Plan[]; seen: Record<string, { name: string; on: string }>; homes: HouseName[]; lenders: string[]; now: string }) {
  const { busy, run } = useSave(), set = (id: string, row: Partial<Plan>, done: string) => run(() => ok(createClient().from("cash_plans").update(row).eq("id", id)), done), where = (p: Plan) => ({ cost: ["that project's Expenses", `/projek/${p.project_id}?tab=belanja`], owner: ["that project's Sale money or Expenses", `/projek/${p.project_id}?tab=jualan`], sale: ["that project's Sale money", `/projek/${p.project_id}?tab=jualan`], loan: ["Finance", "/kewangan"], other: ["Finance", "/kewangan"] })[p.kind];
  return (
    <ul className="panel divide-y divide-line px-4 sm:px-6">{list.map((p) => { const on = nextOn(p), open = isOpen(p), hit = seen[p.id], home = homes.find((h) => h.id === p.project_id); return (
      <li key={p.id} className="flex flex-wrap items-start gap-x-4 gap-y-3 py-4">
        <div className="min-w-0 flex-1 basis-56"><p className={`font-medium break-words ${p.cancelled_at ? "text-dim line-through" : ""}`}>{p.title}</p>
          <p className="text-sm break-words text-dim">{p.cancelled_at ? "Cancelled" : !open ? "Done" : <><span className={on < now ? "text-bad" : ""}>{on < now ? "Was due " : ""}{day(on)}</span>{` · ${SURE[p.certainty]}`}</>}{[p.monthly && `every month${p.until ? ` until ${day(p.until)}` : ""}`, home && `Project ${home.no}`, p.party, p.notes].filter(Boolean).map((t) => ` · ${t}`)}</p>
          {hit && <p className="mt-1 text-sm text-lamp">Left out of the forecast, because it looks recorded already: {hit.name}, {day(hit.on)}. <button type="button" disabled={busy} className="underline underline-offset-4" onClick={() => set(p.id, { not_recorded: true }, "Counted in the forecast again")}>It is a different payment</button></p>}</div>
        <p className="num font-semibold">{signed(p.flow === "in" ? p.amount : -p.amount)}</p>
        {open && <div className="flex items-center gap-1">
          <Dialog title={p.flow === "in" ? "Has this money arrived?" : "Has this been paid?"} className="btn" button={<><Tick className="size-4" />Done</>}>{(close) => <><p className="text-dim">{p.title}, {rm(p.amount)}. {p.monthly ? "The plan moves on to next month." : "It leaves the forecast."} {hit ? "The payment is recorded already." : <>This does not record the money itself. Record it in <Link href={where(p)[1]} className="text-ink underline underline-offset-4">{where(p)[0]}</Link>, or your balance will be wrong.</>}</p><button type="button" className="btn btn-main mt-5" disabled={busy} onClick={() => { close(); set(p.id, { times_done: p.times_done + 1, not_recorded: false }, p.monthly ? "Moved on to next month" : "Marked as done"); }}>Mark as done</button></>}</Dialog>
          <Dialog title="Edit plan" label={`Edit plan: ${p.title}`} className="btn btn-icon" button={<Pencil className="size-4" />}>{(close) => <PlanForm p={p} homes={homes} lenders={lenders} close={close} />}</Dialog>
          <Confirm title="Cancel this plan?" text={`${p.title}, ${rm(p.amount)}. It leaves the forecast and stays on the list as cancelled.`} verb="Cancel plan" label={`Cancel plan: ${p.title}`} busy={busy} className="btn btn-icon" button={<XCircle className="size-4" />} action={() => set(p.id, { cancelled_at: new Date().toISOString() }, "Plan cancelled")} /></div>}
      </li>); })}</ul>
  );
}

// ------------------------------------------------------------ what if
type Lever = { key: keyof Sim; label: string; unit: "rm" | "days" | "%" | "n" | "months"; max: number; step: number };
const LEVERS: [string, Lever[]][] = [
  ["Take on more houses", [{ key: "houses", label: "New houses", unit: "n", max: 5, step: 1 }, { key: "capital", label: "Al-Arf money needed for each", unit: "rm", max: 200000, step: 5000 }, { key: "profit", label: "Profit from each", unit: "rm", max: 300000, step: 5000 }, { key: "months", label: "Months until the money is back", unit: "months", max: 12, step: 1 }]],
  ["Sales go worse than planned", [{ key: "sell", label: "Unsold houses sell later by", unit: "days", max: 240, step: 30 }, { key: "money", label: "Buyers' loans pay out later by", unit: "days", max: 180, step: 30 }, { key: "price", label: "Unsold houses sell for less", unit: "%", max: 30, step: 1 }, { key: "reno", label: "Renovation left costs more", unit: "%", max: 100, step: 5 }]],
  ["Money in and out of the company", [{ key: "loan", label: "New financing received today", unit: "rm", max: 500000, step: 10000 }, { key: "instalment", label: "Its monthly instalment", unit: "rm", max: 20000, step: 250 }, { key: "withdraw", label: "Money taken out today", unit: "rm", max: 200000, step: 5000 }, { key: "overhead", label: "Extra running costs each month", unit: "rm", max: 30000, step: 500 }]],
];
const value = (n: number, u: Lever["unit"]) => (u === "rm" ? rm(n) : u === "%" ? `${n}%` : u === "n" ? String(n) : `${n} ${n === 1 ? u.slice(0, -1) : u}`);
export function WhatIf({ open, list, reserve, now, usual }: { open: number; list: Event[]; reserve: number; now: string; usual: { capital: number; profit: number } | null }) {
  const start: Sim = { ...SIM, capital: Math.min(200000, Math.round((usual?.capital ?? 50000) / 5000) * 5000), profit: Math.max(0, Math.min(300000, Math.round((usual?.profit ?? 0) / 5000) * 5000)) }, [s, setS] = useState(start);
  const base = balances(open, list, now), sim = balances(open, simulate(list, s, now), now), a = outlook(base, reserve, now), b = outlook(sim, reserve, now), changed = base.some((n, i) => n !== sim[i]);
  const rows: [string, string, string, boolean][] = [["Lowest cash", rm(a.low), rm(b.low), b.low < 0], ["On", day(a.lowOn), day(b.lowOn), false], ["Cash runs out on", a.shortOn ? day(a.shortOn) : "Does not", b.shortOn ? day(b.shortOn) : "Does not", b.shortOn !== null], ["Extra money needed", rm(a.need), rm(b.need), b.need > 0], ["Room to spend today", rm(a.room), rm(b.room), false]];
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[1fr_1.25fr]">
      <section aria-label="Changes to try" className="panel p-6 sm:p-7"><div className="flex items-center justify-between gap-3"><h2 className="text-xl font-semibold">What if…</h2><button type="button" className="btn" onClick={() => setS(start)}><RotateCcw className="size-4" />Reset</button></div><p className="mt-1 text-sm text-dim">Nothing here is saved, and your records do not change.</p>
        {LEVERS.map(([title, levers]) => <fieldset key={title} className="mt-6 border-t border-line pt-5"><legend className="sr-only">{title}</legend><p className="mb-3 font-semibold" aria-hidden>{title}</p><div className="grid gap-4">{levers.map((l) => <label key={l.key} className="block text-sm"><span className="flex justify-between gap-3"><span>{l.label}</span><span className="num font-semibold">{value(s[l.key], l.unit)}</span></span><input type="range" min={l.key === "months" ? 1 : 0} max={l.max} step={l.step} value={s[l.key]} onChange={(e) => setS({ ...s, [l.key]: Number(e.target.value) })} className="mt-2 h-6 w-full accent-lamp" /></label>)}</div></fieldset>)}
      </section>
      <div className="grid gap-5 lg:sticky lg:top-6"><section aria-label="Result" className="panel p-6 sm:p-7"><p data-testid="verdict" aria-live="polite" className={`mb-5 text-lg font-semibold ${b.shortOn ? "text-bad" : b.need > 0 ? "text-lamp" : "text-good"}`}>{b.shortOn ? `Cash runs out on ${day(b.shortOn)}. You would need ${rm(b.need)} more.` : b.need > 0 ? `Cash stays above zero, but drops ${rm(b.need)} below your reserve.` : reserve > 0 ? "Cash stays above your reserve all year." : "Cash stays above zero all year."}</p>
        <CashChart now={now} reserve={reserve} lines={[{ name: "Now", color: NOW_LINE, values: base }, ...(changed ? [{ name: "What if", color: SIM_LINE, values: sim }] : [])]} />
        <table className="mt-6 w-full text-sm"><thead><tr className="text-dim"><th className="py-2 text-left font-normal"><span className="sr-only">Figure</span></th><th className="py-2 text-right font-normal">Now</th><th className="py-2 text-right font-normal">What if</th></tr></thead><tbody>{rows.map(([k, x, y, bad]) => <tr key={k} className="border-t border-line"><th scope="row" className="py-2.5 pr-2 text-left font-normal">{k}</th><td className="num py-2.5 pl-2 text-right text-dim">{x}</td><td className={`num py-2.5 pl-2 text-right font-semibold ${bad ? "text-bad" : ""}`}>{y}</td></tr>)}</tbody></table></section>
        <p className="text-sm text-dim"><CalendarClock className="mr-1.5 inline size-4 align-[-3px]" />A new house takes its money over the first three months and gives it back, with the profit, when it is sold.</p></div>
    </div>
  );
}
