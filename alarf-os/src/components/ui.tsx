"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { toast } from "sonner";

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
  [/JWT|session|row-level security/i, "Your session has ended. Log in again."],
  [/fetch|network/i, "Could not connect. Check your internet and try again."],
];
/** Runs a save, shows what happened, then reloads the figures on the page. `fn` throws a readable message or a database error. */
export function useSave() {
  const router = useRouter(), [busy, setBusy] = useState(false), [refreshing, start] = useTransition();
  const run = async (fn: () => Promise<unknown>, done?: string, after?: () => void) => {
    if (busy) return;
    setBusy(true);
    try { await fn(); if (done) toast.success(done); after?.(); start(() => router.refresh()); }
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

export function Confirm({ title, text, action, button, className, label, busy }: { title: string; text: string; action: () => void; button: React.ReactNode; className?: string; label?: string; busy?: boolean }) {
  return (
    <Dialog title={title} button={button} className={className} label={label}>
      {(close) => <><p className="text-dim">{text}</p><div className="mt-5 flex justify-end gap-2"><button type="button" className="btn" onClick={close}>Cancel</button><button type="button" className="btn bg-bad! text-bg!" disabled={busy} onClick={() => { close(); action(); }}>Delete</button></div></>}
    </Dialog>
  );
}
