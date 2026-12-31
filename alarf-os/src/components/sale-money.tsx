"use client";

import { useState } from "react";
import { Check, Lock, LockOpen, Paperclip, Plus, XCircle } from "lucide-react";
import { day, readRM, rm, today, type CostKey } from "@/lib/calc";
import { removeFiles, upload } from "@/lib/files";
import type { position } from "@/lib/returns";
import { createClient } from "@/lib/supabase/client";
import type { Project, SaleMoney } from "@/lib/types";
import { CancelRecord, Dialog, Field, Money, ok, useSave } from "./ui";

const KIND = { in: "Received from the buyer", refund: "Returned to the buyer", owner: "Paid to the owner" } as const;
type X = ReturnType<typeof position>;

function MoneyForm({ p, x, first, close }: { p: Project; x: X; first: SaleMoney["kind"]; close: () => void }) {
  const { busy, run } = useSave(), [kind, setKind] = useState(first), left = kind === "in" ? x.toCome : kind === "owner" ? Math.min(x.ownerDue, x.heldForOwner) : x.received - x.settled;
  return (
    <form className="grid gap-4 sm:grid-cols-2" onSubmit={(ev) => {
      ev.preventDefault();
      const f = new FormData(ev.currentTarget), text = (k: string) => String(f.get(k) ?? "").trim() || null, file = f.get("receipt") as File;
      run(async () => {
        const amount = readRM(text("amount") ?? ""), on = text("on_date")!, db = createClient();
        if (!amount) throw new Error("The amount is not valid. Example: 1,250.50");
        if (on > today()) throw new Error("The date cannot be later than today. Record it once the money has moved.");
        const receipt = file?.size ? await upload(file, p.id) : null;
        try { await ok(db.from("sale_money").insert({ project_id: p.id, kind, on_date: on, amount, reference: text("reference"), notes: text("notes"), receipt_path: receipt })); }
        catch (e) { await removeFiles([receipt]); throw e; }
      }, kind === "in" ? "Payment recorded" : kind === "owner" ? "Payment to owner recorded" : "Refund recorded", close);
    }}>
      <Field label="What happened" className="sm:col-span-2"><select value={kind} onChange={(e) => setKind(e.target.value as SaleMoney["kind"])} className="field">{Object.entries(KIND).filter(([k]) => k === "owner" || !p.paid_date).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
      <Field label="Amount" hint={kind === "in" ? `Still to come: ${rm(left)}` : kind === "owner" ? `Can be paid now: ${rm(left)}` : `Can be returned: ${rm(left)}`}><Money name="amount" required autoFocus /></Field>
      <Field label="Date"><input type="date" name="on_date" required max={today()} defaultValue={today()} className="field" /></Field>
      <Field label="Reference no."><input name="reference" maxLength={80} className="field" /></Field>
      <Field label="Notes"><input name="notes" maxLength={1000} className="field" /></Field>
      <Field label="Slip" hint="Photo or PDF" className="sm:col-span-2"><input type="file" name="receipt" accept="image/jpeg,image/png,image/webp,application/pdf" className="field text-sm!" /></Field>
      <button className="btn btn-main sm:col-span-2" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
    </form>
  );
}

function CloseForm({ p, close }: { p: Project; close: () => void }) {
  const { busy, run } = useSave();
  return (
    <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); const on = String(new FormData(e.currentTarget).get("on")); run(() => ok(createClient().from("projects").update({ closed_on: on }).eq("id", p.id).select("id").single()), "Project closed", close); }}>
      <p className="text-dim">Closing makes the profit final and locks its expenses and sale money. You can reopen it if something was missed.</p>
      <Field label="Closed on"><input type="date" name="on" required min={p.paid_date!} max={today()} defaultValue={today()} className="field" /></Field>
      <button className="btn btn-main" disabled={busy}>Close project</button>
    </form>
  );
}

/** Money from the buyer, money to the owner, and what is left for Al-Arf. Only for a sold house. */
export function SaleMoneyPanel({ p, x, list }: { p: Project; x: X; list: SaleMoney[] }) {
  const { busy, run } = useSave(), dialog = (first: SaleMoney["kind"], label: string) => <Dialog title="Record sale money" className="btn" button={<><Plus className="size-4" />{label}</>}>{(close) => <MoneyForm p={p} x={x} first={first} close={close} />}</Dialog>;
  const row = (k: string, v: string, c = "") => <div className="flex items-baseline justify-between gap-4 py-2.5"><dt className="text-dim">{k}</dt><dd className={`num text-right ${c}`}>{v}</dd></div>;
  const full = !x.paid && p.receipts > 0 && x.toCome === 0;
  const markFull = () => run(async () => {
    const last = list.filter((m) => m.kind === "in" && !m.voided_at).map((m) => m.on_date).concat(p.sold_date!).sort().at(-1)!;
    await ok(createClient().from("projects").update({ paid_date: last }).eq("id", p.id).select("id").single());
  }, "Marked as received in full");
  return (
    <section aria-label="Sale money" className="panel mt-5 p-6 sm:p-8">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-semibold">Sale money</h2>
        {x.stage !== "closed" && <div className="flex flex-wrap gap-2">{!p.paid_date && dialog("in", "Payment received")}{x.ownerDue > 0 && x.heldForOwner > 0 && dialog("owner", "Pay owner")}</div>}</div>
      <div className="grid gap-x-10 md:grid-cols-2">
        <dl className="divide-y divide-line">{row("Sale price", rm(p.sale_price))}{row("Cash received", rm(x.received), "font-semibold")}{row("Still to come from the buyer", rm(x.toCome), x.toCome > 0 ? "text-lamp" : "")}</dl>
        <dl className="divide-y divide-line border-t border-line md:border-t-0">{row("Owner's net price", rm(p.deal_price))}{row("Paid to the owner so far", rm(p.advance + x.settled))}{row("Still owed to the owner", rm(x.ownerDue), x.ownerDue > 0 ? "text-lamp" : "")}</dl>
      </div>
      <div className="mt-4 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-t border-line pt-4"><p className="font-medium">Al-Arf cash from this project</p><p className={`num text-lg font-semibold ${x.ownCash < 0 ? "text-bad" : "text-good"}`}>{rm(x.ownCash)}</p>
        <p className="w-full text-sm text-dim">Cash received, less what belongs to the owner and what Al-Arf has paid out{x.cashOnCash !== null && `. Cash return so far: ${x.cashOnCash.toFixed(1)}%`}.{x.outstanding > 0 && ` ${rm(x.outstanding)} of costs is still to be paid.`}</p></div>
      {full && <p className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-raised px-4 py-3">The payments add up to the full sale price.<button type="button" className="btn btn-main" disabled={busy} onClick={markFull}><Check className="size-4" />Mark as received in full</button></p>}
      {p.paid_date && p.receipts === 0 && <p className="mt-4 text-sm text-dim">Marked as received in full on {day(p.paid_date)}, without separate payments.</p>}
      {list.length > 0 && <ul className="mt-4 divide-y divide-line border-t border-line">{list.map((m) => (
        <li key={m.id} className="flex items-center gap-2 py-3"><div className="min-w-0 flex-1"><p className={m.voided_at ? "text-dim line-through" : "font-medium"}>{KIND[m.kind]}</p><p className="text-sm break-words text-dim">{m.voided_at ? `Cancelled: ${m.void_reason}` : [day(m.on_date), m.reference && `Ref. ${m.reference}`, m.notes].filter(Boolean).join(" · ")}</p>
          {m.receipt && <a href={m.receipt} target="_blank" rel="noreferrer" className="mt-0.5 inline-flex items-center gap-1 text-sm underline underline-offset-4"><Paperclip className="size-3.5" />View slip</a>}</div>
          <p className={`num font-semibold ${m.voided_at ? "text-dim line-through" : ""}`}>{m.kind === "in" ? "+" : "−"}{rm(m.amount)}</p>
          {!m.voided_at && x.stage !== "closed" && <CancelRecord table="sale_money" id={m.id} what={`${KIND[m.kind]}, ${rm(m.amount)}`} label="Cancel this payment" />}</li>))}</ul>}
      <div className="mt-5 border-t border-line pt-5">
        {x.stage === "closed" ? <div className="flex flex-wrap items-center justify-between gap-3"><p className="flex items-center gap-2 font-medium text-good"><Lock className="size-4" />Closed on {day(p.closed_on)}. The profit is final.</p>
          <button type="button" className="btn" disabled={busy} onClick={() => run(() => ok(createClient().from("projects").update({ closed_on: null }).eq("id", p.id).select("id").single()), "Project reopened")}><LockOpen className="size-4" />Reopen</button></div>
          : x.toClose.length ? <div className="text-sm"><p className="font-medium">Before this project can be closed</p><ul className="mt-2 grid gap-1 text-dim">{x.toClose.map((t) => <li key={t}>• {t}</li>)}</ul></div>
          : <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-dim">Everything is paid. Close the project to make its profit final.</p><Dialog title="Close this project?" className="btn btn-main" button={<><Lock className="size-4" />Close project</>}>{(close) => <CloseForm p={p} close={close} />}</Dialog></div>}
      </div>
    </section>
  );
}

/** Says that an expected cost has nothing more to pay, or takes that back. */
export function DoneCost({ id, cost, label, done, all }: { id: string; cost: CostKey; label: string; done: boolean; all: string[] }) {
  const { busy, run } = useSave();
  return <button type="button" className="inline-flex min-h-9 items-center gap-1 underline underline-offset-4 disabled:opacity-50" aria-label={`${done ? "Undo finished" : "No more to pay"}: ${label}`} disabled={busy} onClick={() => run(() => ok(createClient().from("projects").update({ done_costs: done ? all.filter((c) => c !== cost) : [...all, cost] }).eq("id", id).select("id").single()), done ? `${label}: open again` : `${label}: finished`)}>{done ? "Undo" : <><XCircle className="size-3.5" />No more to pay</>}</button>;
}
