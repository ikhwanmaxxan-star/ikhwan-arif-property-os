"use client";

import { useState } from "react";
import Link from "next/link";
import { FileDown, Pencil, Plus, Trash2, XCircle } from "lucide-react";
import { day, readRM, rm, today } from "@/lib/calc";
import { DEDUCTIONS, EARNINGS, EMPLOYER, monthName, monthsBack, pay, ps, startLines, type Line } from "@/lib/payslip";
import { createClient } from "@/lib/supabase/client";
import type { Payslip, Staff } from "@/lib/types";
import { METHODS } from "@/lib/voucher";
import { en } from "@/lib/words";
import { Confirm, Dialog, Field, Money, ok, useSave } from "./ui";

type Row = Staff & { slips: Payslip[] };
type Draft = { label: string; amount: string };

function StaffForm({ s, close }: { s?: Staff; close: () => void }) {
  const { busy, run } = useSave();
  const input = (name: keyof Staff, label: string, max: number, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => <Field label={label}><input name={name} maxLength={max} defaultValue={String(s?.[name] ?? "")} className="field" {...extra} /></Field>;
  return (
    <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget), text = (k: string) => String(f.get(k) ?? "").trim() || null;
      run(async () => {
        const basic = text("basic") === null ? 0 : readRM(text("basic")!);
        if (!text("name")) throw new Error("Enter the person's name.");
        if (basic === null) throw new Error("The basic salary is not valid. Example: 2,500");
        const row = { ...Object.fromEntries(["name", "ic", "position", "phone", "joined_on", "epf_no", "socso_no", "tax_no", "bank", "account"].map((k) => [k, text(k)])), basic, active: f.get("active") !== "tidak" }, db = createClient();
        await ok(s ? db.from("staff").update(row).eq("id", s.id) : db.from("staff").insert(row));
      }, "Staff record saved", close);
    }}>
      <Field label="Full name" className="sm:col-span-2"><input name="name" required maxLength={160} defaultValue={s?.name} className="field" /></Field>
      {input("ic", "IC no.", 30)}{input("position", "Position", 80)}
      <Field label="Monthly basic salary" hint="Leave empty if paid by commission only"><Money name="basic" defaultValue={s?.basic || ""} /></Field>
      {input("joined_on", "Started work on", 10, { type: "date" })}
      {input("bank", "Bank", 60)}{input("account", "Bank account no.", 40, { inputMode: "numeric" })}
      {input("epf_no", "EPF (KWSP) no.", 30)}{input("socso_no", "SOCSO (PERKESO) no.", 30)}
      {input("tax_no", "Income tax no.", 30)}{input("phone", "Phone", 30, { type: "tel" })}
      {s && <Field label="Status"><select name="active" defaultValue={s.active ? "ya" : "tidak"} className="field"><option value="ya">Still working here</option><option value="tidak">Has left</option></select></Field>}
      <button className="btn btn-main sm:col-span-2" disabled={busy}>Save staff</button>
    </form>
  );
}

function Lines({ title, hint, rows, set }: { title: string; hint?: string; rows: Draft[]; set: (r: Draft[]) => void }) {
  const edit = (i: number, k: keyof Draft, v: string) => set(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  return (
    <fieldset className="min-w-0"><legend className="text-sm font-semibold">{title}</legend>{hint && <p className="text-[13px] text-dim">{hint}</p>}
      <div className="mt-2 grid gap-2">{rows.map((r, i) => <div key={i} className="grid grid-cols-[1.2fr_1fr] gap-2"><input aria-label={`${title}, item ${i + 1}`} maxLength={60} placeholder="Item" value={r.label} onChange={(e) => edit(i, "label", e.target.value)} className="field" /><Money aria-label={`${title}, ${r.label || `amount ${i + 1}`}`} placeholder="0.00" value={r.amount} onChange={(e) => edit(i, "amount", e.target.value)} /></div>)}</div>
      {rows.length < 12 && <button type="button" className="mt-1 inline-flex min-h-11 items-center gap-1.5 text-sm text-dim hover:text-ink" onClick={() => set([...rows, { label: "", amount: "" }])}><Plus className="size-4" />Add a line to {title.toLowerCase()}</button>}
    </fieldset>
  );
}

function PayslipForm({ s, close }: { s: Row; close: () => void }) {
  const { busy, run } = useSave(), live = s.slips.filter((p) => !p.voided_at), last = live[0], taken = new Set(live.map((p) => p.month)), months = monthsBack(today(), 24);
  const [month, setMonth] = useState(months.find((m) => !taken.has(m)) ?? months[0]), [basic, setBasic] = useState(s.basic ? String(s.basic) : "");
  const [earnings, setEarnings] = useState(() => startLines(EARNINGS, last?.earnings)), [deductions, setDeductions] = useState(() => startLines(DEDUCTIONS, last?.deductions)), [employer, setEmployer] = useState(() => startLines(EMPLOYER, last?.employer));
  /** Filled lines only. A line that cannot be read is refused, never dropped. */
  const read = (rows: Draft[]): Line[] => rows.flatMap((r) => {
    if (!r.amount.trim()) return [];
    const amount = readRM(r.amount), label = r.label.trim();
    if (amount === null) throw new Error(`The amount for ${label || "one line"} is not valid. Example: 250.50`);
    if (!amount) return [];
    if (!label) throw new Error("One amount has no item name. Write what it is for.");
    return [{ label, amount }];
  });
  const loose = (rows: Draft[]) => rows.map((r) => ({ label: r.label, amount: readRM(r.amount) ?? 0 })), t = pay(readRM(basic) ?? 0, loose(earnings), loose(deductions));
  return (
    <form className="grid gap-6" onSubmit={(e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget), text = (k: string) => String(f.get(k) ?? "").trim() || null;
      run(async () => {
        const base = basic.trim() ? readRM(basic) : 0;
        if (base === null) throw new Error("The basic salary is not valid. Example: 2,500");
        if (t.net < 0) throw new Error("The deductions are more than the gross pay. Check the amounts.");
        await ok(createClient().from("payslips").insert({ staff_id: s.id, month, paid_on: text("paid_on"), method: text("method"), reference: text("reference"), notes: text("notes"), basic: base, earnings: read(earnings), deductions: read(deductions), employer: read(employer) }));
      }, `${monthName(month)} payslip created`, close);
    }}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Pay for the month of"><select value={month} onChange={(e) => setMonth(e.target.value)} className="field">{months.map((m) => <option key={m} value={m} disabled={taken.has(m)}>{monthName(m)}{taken.has(m) ? " (already done)" : ""}</option>)}</select></Field>
        <Field label="Payment date"><input type="date" name="paid_on" required defaultValue={today()} className="field" /></Field>
        <Field label="Payment method"><select name="method" defaultValue={last?.method ?? METHODS[0]} className="field">{METHODS.map((m) => <option key={m} value={m}>{en(m)}</option>)}</select></Field>
        <Field label="Transfer reference no."><input name="reference" maxLength={80} className="field" /></Field>
        <Field label="Basic salary"><Money value={basic} onChange={(e) => setBasic(e.target.value)} /></Field>
      </div>
      <Lines title="Other earnings" rows={earnings} set={setEarnings} />
      <Lines title="Deductions" hint={last ? "Copied from the last payslip. Check them first." : "Use the official EPF, SOCSO and LHDN amounts. Leave empty what does not apply."} rows={deductions} set={setDeductions} />
      {last && t.gross !== last.gross && <p role="status" className="rounded-xl bg-raised px-4 py-3 text-sm text-lamp">Gross pay changed from {rm(last.gross)} to {rm(t.gross)}. Check EPF, SOCSO, EIS and PCB again, including the employer contributions.</p>}
      <Lines title="Employer contributions" hint="Paid by the company, not taken from the person's pay" rows={employer} set={setEmployer} />
      <Field label="Notes"><input name="notes" maxLength={300} className="field" /></Field>
      <div className="flex flex-wrap items-end justify-between gap-3 border-t border-line pt-5"><p className="num text-sm text-dim">Gross {rm(t.gross)}, deductions {rm(t.deducted)}</p><p className="text-right"><span className="block text-sm text-dim">Net pay</span><span data-testid="net" className={`figure mt-1 block text-3xl ${t.net < 0 ? "text-bad" : ""}`}>{rm(t.net)}</span></p></div>
      <p className="text-[13px] text-dim">A payslip cannot be changed or deleted once created, only cancelled.</p>
      <button className="btn btn-main" disabled={busy}>{busy ? "Saving…" : "Create payslip"}</button>
    </form>
  );
}

function Slip({ p }: { p: Payslip }) {
  const { busy, run } = useSave(), dead = Boolean(p.voided_at), name = `${ps(p.no)}`;
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
      <div className="min-w-0 flex-1 basis-52"><p className={`num font-medium ${dead ? "text-dim line-through" : ""}`}>{monthName(p.month)} · {rm(p.net)}</p><p className="text-sm break-words text-dim">{dead ? `${name}. Cancelled: ${p.void_reason}` : `${name} · paid ${day(p.paid_on)}`}</p></div>
      <div className="flex items-center gap-1">
        <a href={`/payslip?id=${p.id}`} target="_blank" rel="noreferrer" className="btn" aria-label={`PDF ${name}`}><FileDown className="size-4" />PDF</a>
        {!dead && <Dialog title={`Cancel ${name}?`} label={`Cancel ${name}`} className="btn btn-icon" button={<XCircle className="size-4" />}>{(close) => (
          <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); const why = String(new FormData(e.currentTarget).get("why")).trim(); run(async () => { if (!why) throw new Error("Write why it is cancelled."); await ok(createClient().from("payslips").update({ voided_at: new Date().toISOString(), void_reason: why }).eq("id", p.id)); }, "Payslip cancelled", close); }}>
            <p className="text-dim">This payslip stays on record marked CANCELLED. You can then create a new one for {monthName(p.month)}.</p>
            <Field label="Reason for cancelling"><input name="why" required maxLength={300} className="field" /></Field>
            <button className="btn bg-bad! text-bg!" disabled={busy}>Cancel payslip</button>
          </form>)}</Dialog>}
      </div>
    </li>
  );
}

export function StaffList({ list, hasLogo }: { list: Row[]; hasLogo: boolean }) {
  const { busy, run } = useSave();
  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><p className="max-w-md text-sm text-dim">{hasLogo ? "Payslips use the name, SSM number, address and logo from Settings." : <>No logo yet. <Link href="/tetapan" className="text-ink underline underline-offset-4">Upload one in Settings</Link> so it appears on payslips.</>}</p>
        <Dialog title="New staff" button={<><Plus className="size-4" />New staff</>} className="btn btn-main">{(close) => <StaffForm close={close} />}</Dialog></div>
      {!list.length && <p className="panel px-5 py-12 text-center text-dim">No staff yet. Add someone first, then create their payslip here each month.</p>}
      <div className="grid gap-5">{list.map((s) => (
        <article key={s.id} aria-label={s.name} className="panel p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1 basis-56"><h2 className="text-lg font-semibold break-words">{s.name}</h2><p className="num text-sm break-words text-dim">{[!s.active && "Has left", s.position, s.basic ? `basic salary ${rm(s.basic)}` : "no basic salary"].filter(Boolean).join(" · ")}</p></div>
            <div className="flex flex-wrap items-center gap-1">{s.active && <Dialog title={`Payslip ${s.name}`} className="btn btn-main" button={<><Plus className="size-4" />Create payslip</>}>{(close) => <PayslipForm s={s} close={close} />}</Dialog>}
              <Dialog title="Edit staff" label={`Edit ${s.name}`} className="btn btn-icon" button={<Pencil className="size-4" />}>{(close) => <StaffForm s={s} close={close} />}</Dialog>
              {!s.slips.length && <Confirm title="Delete this staff record?" text={s.name} label={`Delete ${s.name}`} busy={busy} className="btn btn-icon" button={<Trash2 className="size-4" />} action={() => run(() => ok(createClient().from("staff").delete().eq("id", s.id)), "Staff record deleted")} />}</div>
          </div>
          {s.slips.length ? <ul className="mt-4 divide-y divide-line border-t border-line">{s.slips.map((p) => <Slip key={p.id} p={p} />)}</ul> : <p className="mt-4 border-t border-line pt-4 text-sm text-dim">No payslips yet.</p>}
          {s.slips.filter((p) => !p.voided_at).length > 1 && <a href={`/payslip?staf=${s.id}`} target="_blank" rel="noreferrer" className="btn mt-3"><FileDown className="size-4" />All payslips in one PDF</a>}
        </article>))}</div>
    </>
  );
}
