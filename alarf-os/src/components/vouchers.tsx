"use client";

import { useRef, useState } from "react";
import { FileDown, Paperclip, Plus, Upload, XCircle } from "lucide-react";
import { day, readRM, rm, today } from "@/lib/calc";
import { removeFiles, upload } from "@/lib/files";
import { createClient } from "@/lib/supabase/client";
import type { Expense, Voucher } from "@/lib/types";
import { METHODS, pv } from "@/lib/voucher";
import { en } from "@/lib/words";
import { Dialog, Field, Money, ok, useSave } from "./ui";

const sum = (list: { amount: number }[]) => Math.round(list.reduce((n, x) => n + x.amount * 100, 0)) / 100;
const plain = (n: number) => String(Math.round(n * 100) / 100);

function VoucherForm({ e, left, last, close }: { e: Expense; left: number; last?: Voucher; close: () => void }) {
  const { busy, run } = useSave(), [each, setEach] = useState(plain(left)), [times, setTimes] = useState("1");
  const [rows, setRows] = useState([{ amount: plain(left), date: today(), ref: "" }]);
  const spread = (amount: string, count: string) => {
    setEach(amount); setTimes(count);
    const n = Math.min(36, Math.max(1, Math.floor(Number(count)) || 1));
    setRows((old) => Array.from({ length: n }, (_, i) => ({ amount, date: n > 1 && old.length === 1 ? "" : (old[i]?.date ?? ""), ref: old[i]?.ref ?? "" })));
  };
  const edit = (i: number, k: "amount" | "date" | "ref", v: string) => setRows(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  const total = Math.round(rows.reduce((n, r) => n + (readRM(r.amount) ?? 0) * 100, 0)) / 100, over = total > left;
  return (
    <form className="grid gap-4 sm:grid-cols-2" onSubmit={(ev) => {
      ev.preventDefault();
      const f = new FormData(ev.currentTarget), text = (k: string) => String(f.get(k) ?? "").trim() || null;
      run(async () => {
        const list = rows.map((r) => ({ amount: readRM(r.amount), paid_on: r.date, reference: r.ref.trim() || null }));
        if (list.some((r) => !r.amount)) throw new Error("One of the amounts is not valid. Example: 10,000");
        if (list.some((r) => !r.paid_on)) throw new Error("Enter the date of each payment, using the day you really made the transfer.");
        if (list.some((r) => r.paid_on > today())) throw new Error("A payment date cannot be later than today.");
        if (over) throw new Error(`The vouchers total ${rm(total)}, more than the ${rm(left)} left.`);
        const shared = { expense_id: e.id, project_id: e.project_id, payee: text("payee"), payee_id: text("payee_id"), payee_bank: text("payee_bank"), payee_account: text("payee_account"), method: text("method"), description: text("description") };
        await ok(createClient().from("vouchers").insert(list.sort((a, b) => a.paid_on.localeCompare(b.paid_on)).map((r) => ({ ...shared, ...r }))));
      }, rows.length > 1 ? `${rows.length} vouchers created` : "Voucher created", close);
    }}>
      <Field label="Paid to"><input name="payee" required maxLength={160} defaultValue={last?.payee ?? e.paid_to ?? ""} className="field" /></Field>
      <Field label="Payee SSM or IC no."><input name="payee_id" maxLength={60} defaultValue={last?.payee_id ?? ""} className="field" /></Field>
      <Field label="Payee bank"><input name="payee_bank" maxLength={60} defaultValue={last?.payee_bank ?? ""} className="field" /></Field>
      <Field label="Payee account no."><input name="payee_account" maxLength={40} inputMode="numeric" defaultValue={last?.payee_account ?? ""} className="field" /></Field>
      <Field label="Payment method"><select name="method" defaultValue={last?.method ?? METHODS[0]} className="field">{METHODS.map((m) => <option key={m} value={m}>{en(m)}</option>)}</select></Field>
      <Field label="What the payment is for"><input name="description" required maxLength={300} defaultValue={(last && en(last.description)) ?? [en(e.category), e.notes].filter(Boolean).join(": ").slice(0, 300)} className="field" /></Field>
      <Field label="Amount of each payment"><Money value={each} onChange={(ev) => spread(ev.target.value, times)} /></Field>
      <Field label="Number of payments"><input type="number" min={1} max={36} value={times} onChange={(ev) => spread(each, ev.target.value)} className="field num" /></Field>
      <fieldset className="min-w-0 sm:col-span-2"><legend className="mb-2 text-sm font-medium">Payments</legend>
        <ol className="grid gap-4">{rows.map((r, i) => (
          <li key={i} className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_1fr_1fr]">
            <Money aria-label={`Payment ${i + 1} amount`} required value={r.amount} onChange={(ev) => edit(i, "amount", ev.target.value)} />
            <input type="date" aria-label={`Payment ${i + 1} date`} required max={today()} value={r.date} onChange={(ev) => edit(i, "date", ev.target.value)} className="field" />
            <input aria-label={`Payment ${i + 1} reference`} placeholder="Transfer reference no." maxLength={80} value={r.ref} onChange={(ev) => edit(i, "ref", ev.target.value)} className="field col-span-2 sm:col-span-1" />
          </li>))}</ol>
        <p className={`num mt-3 text-sm ${over ? "text-bad" : "text-dim"}`} role="status">Total {rm(total)} of {rm(left)} left{over && ". Too much: lower the amounts or correct the expense first."}</p>
      </fieldset>
      <p className="text-[13px] text-dim sm:col-span-2">Fill this in from the real transfer slips. A voucher cannot be changed or deleted once created, only cancelled.</p>
      <button className="btn btn-main sm:col-span-2" disabled={busy || over}>{busy ? "Saving…" : rows.length > 1 ? `Create ${rows.length} vouchers` : "Create voucher"}</button>
    </form>
  );
}

function Row({ v }: { v: Voucher }) {
  const { busy, run } = useSave(), file = useRef<HTMLInputElement>(null), dead = Boolean(v.voided_at);
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
      <div className="min-w-0 flex-1 basis-56"><p className={`num font-medium ${dead ? "text-dim line-through" : ""}`}>{pv(v.no)} · {rm(v.amount)}</p>
        <p className="text-sm break-words text-dim">{dead ? `Cancelled: ${v.void_reason}` : [day(v.paid_on), v.payee, v.reference && `Ref. ${v.reference}`].filter(Boolean).join(" · ")}</p>
        {v.slip && <a href={v.slip} target="_blank" rel="noreferrer" className="mt-0.5 inline-flex items-center gap-1 text-sm underline underline-offset-4"><Paperclip className="size-3.5" />View slip</a>}</div>
      <div className="flex items-center gap-1">
        {!dead && !v.slip_path && <><button type="button" className="btn" disabled={busy} onClick={() => file.current?.click()}><Upload className="size-4" />Slip</button>
          <input ref={file} type="file" tabIndex={-1} accept="image/jpeg,image/png,image/webp,application/pdf" className="sr-only" aria-label={`Slip ${pv(v.no)}`} onChange={(ev) => { const f = ev.target.files?.[0]; ev.target.value = ""; if (f) run(async () => { if (f.type !== "application/pdf" && !f.type.startsWith("image/")) throw new Error("Use a PDF or photo of the slip."); const slip_path = await upload(f, v.project_id); try { await ok(createClient().from("vouchers").update({ slip_path }).eq("id", v.id)); } catch (x) { await removeFiles([slip_path]); throw x; } }, "Slip saved"); }} /></>}
        <a href={`/voucher?id=${v.id}`} target="_blank" rel="noreferrer" className="btn" aria-label={`PDF ${pv(v.no)}`}><FileDown className="size-4" />PDF</a>
        {!dead && <Dialog title={`Cancel ${pv(v.no)}?`} label={`Cancel ${pv(v.no)}`} className="btn btn-icon" button={<XCircle className="size-4" />}>{(close) => (
          <form className="grid gap-4" onSubmit={(ev) => { ev.preventDefault(); const why = String(new FormData(ev.currentTarget).get("why")).trim(); run(async () => { if (!why) throw new Error("Write why it is cancelled."); await ok(createClient().from("vouchers").update({ voided_at: new Date().toISOString(), void_reason: why }).eq("id", v.id)); }, "Voucher cancelled", close); }}>
            <p className="text-dim">This voucher stays on record marked CANCELLED, and its number is not used again. You can create a new voucher for the same amount.</p>
            <Field label="Reason for cancelling"><input name="why" required maxLength={300} className="field" /></Field>
            <button className="btn bg-bad! text-bg!" disabled={busy}>Cancel voucher</button>
          </form>)}</Dialog>}
      </div>
    </li>
  );
}

/** Every expense with the payments that make it up. */
export function Vouchers({ projectId, expenses: all, list }: { projectId: string; expenses: Expense[]; list: Voucher[] }) {
  // A cancelled expense stays here only while it has vouchers to show for audit. A refund is not a payment.
  const expenses = all.filter((e) => !e.refund && (!e.voided_at || list.some((v) => v.expense_id === e.id)));
  if (!expenses.length) return <p className="panel px-5 py-10 text-center text-dim">Record an expense in the Expenses tab first. Then create a voucher here for each payment.</p>;
  const live = list.filter((v) => !v.voided_at);
  return (
    <section>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3"><div><p className="text-sm text-dim">Expenses covered by vouchers</p><p data-testid="vouchered" className="figure mt-2 text-4xl">{rm(sum(live))}</p><p className="num mt-2 text-sm text-dim">of {rm(sum(expenses.filter((e) => !e.voided_at)))}</p></div>
        {list.length > 0 && <a href={`/voucher?projek=${projectId}`} target="_blank" rel="noreferrer" className="btn"><FileDown className="size-4" />All vouchers in one PDF</a>}</div>
      <div className="grid gap-5">{expenses.map((e) => {
        const mine = list.filter((v) => v.expense_id === e.id), paid = sum(mine.filter((v) => !v.voided_at)), left = Math.round((e.amount - paid) * 100) / 100;
        return (
          <article key={e.id} aria-label={`Voucher ${en(e.category)} ${rm(e.amount)}`} className="panel p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3"><div className="min-w-0"><h3 className="font-semibold">{en(e.category)} · <span className="num">{rm(e.amount)}</span></h3><p className="text-sm break-words text-dim">{[e.voided_at && "Expense cancelled", day(e.spent_on), e.paid_to].filter(Boolean).join(" · ")}</p></div>
              {left > 0 && !e.voided_at && <Dialog title={`Voucher for ${en(e.category)}`} className="btn btn-main" button={<><Plus className="size-4" />Create voucher</>}>{(close) => <VoucherForm e={e} left={left} last={mine.at(-1)} close={close} />}</Dialog>}</div>
            <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-raised" aria-hidden><span className={`grow block h-full rounded-full ${left > 0 ? "bg-lamp" : "bg-good"}`} style={{ width: `${(paid * 100) / e.amount}%` }} /></div>
            <p className="num mt-2 text-sm text-dim">{e.voided_at ? "Kept for audit" : left > 0 ? `${rm(paid)} covered by vouchers, ${rm(left)} left` : "Every payment has a voucher"}</p>
            {mine.length > 0 && <ul className="mt-3 divide-y divide-line border-t border-line">{mine.map((v) => <Row key={v.id} v={v} />)}</ul>}
          </article>);
      })}</div>
    </section>
  );
}
