"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { X, XCircle } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import type { Person } from "@/lib/types";

const KNOWN: [RegExp, string][] = [
  [/sold_after_start/, "The sold date cannot be earlier than the deal date or the advert date."],
  [/ready_after_deal/, "The renovation cannot finish earlier than the deal date."],
  [/sale_steps_after_sale/, "The SPA, loan and money received dates cannot be earlier than the sold date."],
  [/signed_before_end/, "The signing date cannot be later than the end date."],
  [/sold_needs_price/, "A sold project needs a sale price and a sold date."],
  [/voucher_over_expense/, "The vouchers come to more than this expense. Reload the page and check what is left."],
  [/expense_below_vouchers/, "The amount cannot be less than the vouchers already created. Cancel a voucher first."],
  [/vouchers_expense_id_fkey/, "This expense has vouchers, so it is kept for audit and cannot be deleted."],
  [/voucher_already_voided/, "This voucher has been cancelled and cannot be changed."],
  [/payslip_once_a_month/, "This person already has a payslip for that month. Cancel it first if you want to redo it."],
  [/payslip_negative/, "The deductions are more than the gross pay. Check the amounts."],
  [/payslip_empty/, "Enter a basic salary or at least one earning."],
  [/payslip_already_voided/, "This payslip has been cancelled and cannot be changed."],
  [/payslips_staff_id_fkey/, "This person has payslips, so the record is kept. Press Edit and mark them as having left."],
  [/voucher_expense_cancelled/, "This expense was cancelled or is a refund, so it cannot have a voucher."],
  [/expense_has_vouchers/, "This expense has vouchers. Cancel its vouchers first."],
  [/project_closed/, "This project is closed. Reopen it first, under Sale money."],
  [/sale_money_paid/, "The sale is marked as received in full. Clear Money received under Project progress first."],
  [/sale_money_over_price/, "The payments come to more than the sale price. Check the amount or the sale price."],
  [/sale_money_short/, "The payments recorded do not add up to the sale price yet. Record the rest first."],
  [/sale_money_left/, "This sale has money recorded. Record what was returned to the buyer, or cancel the payments, first."],
  [/sale_money_not_sold/, "Mark the house as sold before recording its sale money."],
  [/sale_refund_over/, "That is more than the buyer has paid."],
  [/sale_owner_over_due/, "That is more than the owner is still owed."],
  [/sale_owner_over_received/, "The owner cannot be paid more than the buyer has paid so far. If Al-Arf paid it from its own money, record it in Expenses as Payment to owner."],
  [/close_owner_unpaid/, "Record the rest of the owner's net price before closing."],
  [/closed_needs_money/, "The sale money must be received in full before closing."],
  [/record_voided/, "This record has been cancelled and cannot be changed."],
  [/record_kept|project_has_records/, "Financial records are kept for audit and cannot be deleted. Cancel or archive instead."],
  [/JWT|session|row-level security/i, "Your session has ended. Log in again."],
  [/fetch|network/i, "Could not connect. Check your internet and try again."],
];
/** Runs a save, shows what happened, then reloads the figures on the page. `fn` throws a readable message or a database error, or returns false when it stopped to ask first. */
export function useSave() {
  const router = useRouter(), [busy, setBusy] = useState(false), [refreshing, start] = useTransition();
  const run = async (fn: () => Promise<unknown>, done?: string, after?: () => void) => {
    if (busy) return;
    setBusy(true);
    try { if ((await fn()) === false) return; if (done) toast.success(done); after?.(); start(() => router.refresh()); }
    catch (e) {
      const text = String((e as { message?: string })?.message ?? e), db = typeof (e as { code?: unknown })?.code === "string";
      console.warn(e);
      toast.error(KNOWN.find(([r]) => r.test(text))?.[1] ?? (db ? "Could not save. Check the details and try again." : text));
    } finally { setBusy(false); }
  };
  return { busy: busy || refreshing, run };
}
/** Turns a database reply into its data, or throws. */
export async function ok<T>(q: PromiseLike<{ data: T; error: unknown }>) { const { data, error } = await q; if (error) throw error; return data; }

export function Field({ label, hint, className, children }: { label: string; hint?: string; className?: string; children: React.ReactNode }) {
  return <label className={`block min-w-0 text-sm font-medium ${className ?? ""}`}><span className="mb-1.5 block">{label}</span>{children}{hint && <span className="mt-1 block text-[13px] font-normal text-dim">{hint}</span>}</label>;
}
export const Money = (p: React.InputHTMLAttributes<HTMLInputElement>) => <span className="relative block"><span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-dim">RM</span><input className="field num pl-11!" inputMode="decimal" autoComplete="off" {...p} /></span>;

/** Staff to choose from. Someone who has left stays in the list only where they are already chosen. */
export const PersonSelect = ({ name, people, value }: { name: string; people: Person[]; value?: string | null }) => <select name={name} defaultValue={value ?? ""} className="field"><option value="">You</option>{people.filter((x) => x.active || x.id === value).map((x) => <option key={x.id} value={x.id}>{x.name}{!x.active && " (left)"}</option>)}</select>;

/** A button that opens a dialog. The body only exists while open, so forms always start fresh. */
export function Dialog({ title, button, className, label, children }: { title: string; button: React.ReactNode; className?: string; label?: string; children: (close: () => void) => React.ReactNode }) {
  const id = useId(), [open, setOpen] = useState(false);
  const box = () => document.getElementById(id) as HTMLDialogElement | null, close = () => box()?.close();
  return (
    <>
      <button type="button" className={className ?? "btn"} aria-label={label} title={label} onClick={() => { setOpen(true); box()?.showModal(); }}>{button}</button>
      <dialog id={id} aria-label={title} onClose={() => setOpen(false)}>
        {open && <div className="p-5 sm:p-6"><div className="mb-4 flex items-center justify-between gap-3"><h2 className="text-xl font-semibold">{title}</h2><button type="button" className="btn btn-icon -mr-2" aria-label="Close" onClick={close}><X className="size-5" /></button></div>{children(close)}</div>}
      </dialog>
    </>
  );
}

/** Cancels a financial record with a reason. It stays on record, crossed out, and stops counting. */
export function CancelRecord({ table, id, what, label }: { table: "expenses" | "entries" | "sale_money"; id: string; what: string; label: string }) {
  const { busy, run } = useSave();
  return (
    <Dialog title={`${label}?`} label={label} className="btn btn-icon" button={<XCircle className="size-4" />}>{(close) => (
      <form className="grid gap-4" onSubmit={(ev) => { ev.preventDefault(); const why = String(new FormData(ev.currentTarget).get("why")).trim(); run(async () => { if (!why) throw new Error("Write why it is cancelled."); await ok(createClient().from(table).update({ voided_at: new Date().toISOString(), void_reason: why }).eq("id", id)); }, "Cancelled and kept on record", close); }}>
        <p className="text-dim">{what}. It stays on record marked as cancelled, with its receipt, and no longer counts. This cannot be undone, but you can record it again.</p>
        <Field label="Reason for cancelling"><input name="why" required maxLength={300} className="field" /></Field>
        <button className="btn bg-bad! text-bg!" disabled={busy}>Cancel record</button>
      </form>)}</Dialog>
  );
}

export function Confirm({ title, text, action, button, className, label, busy, verb = "Delete" }: { verb?: string; title: string; text: string; action: () => void; button: React.ReactNode; className?: string; label?: string; busy?: boolean }) {
  return (
    <Dialog title={title} button={button} className={className} label={label}>
      {(close) => <><p className="text-dim">{text}</p><div className="mt-5 flex justify-end gap-2"><button type="button" className="btn" onClick={close}>Cancel</button><button type="button" className="btn bg-bad! text-bg!" disabled={busy} onClick={() => { close(); action(); }}>{verb}</button></div></>}
    </Dialog>
  );
}
