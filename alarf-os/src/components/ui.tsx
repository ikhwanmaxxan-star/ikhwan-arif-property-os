"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { toast } from "sonner";

const KNOWN: [RegExp, string][] = [
  [/sold_after_start/, "Tarikh terjual tak boleh lebih awal daripada tarikh deal atau tarikh iklan."],
  [/ready_after_deal/, "Tarikh siap renovation tak boleh lebih awal daripada tarikh deal."],
  [/sale_steps_after_sale/, "Tarikh SPA, loan atau duit masuk tak boleh lebih awal daripada tarikh terjual."],
  [/signed_before_end/, "Tarikh sign tak boleh lebih lewat daripada tarikh tamat."],
  [/sold_needs_price/, "Projek terjual perlukan harga jual dan tarikh terjual."],
  [/voucher_over_expense/, "Jumlah voucher melebihi belanja ini. Muat semula halaman dan semak baki."],
  [/expense_below_vouchers/, "Jumlah belanja tak boleh kurang daripada voucher yang dah dibuat. Batalkan voucher dulu."],
  [/vouchers_expense_id_fkey/, "Belanja ini ada voucher, jadi ia kekal untuk rekod audit dan tak boleh dipadam."],
  [/voucher_already_voided/, "Voucher ini dah dibatalkan dan tak boleh diubah."],
  [/payslip_once_a_month/, "Staf ini dah ada payslip untuk bulan itu. Batalkan yang lama dulu kalau nak buat semula."],
  [/payslip_negative/, "Potongan melebihi gaji kasar. Semak semula jumlahnya."],
  [/payslip_empty/, "Isi gaji pokok atau sekurang-kurangnya satu pendapatan."],
  [/payslip_already_voided/, "Payslip ini dah dibatalkan dan tak boleh diubah."],
  [/payslips_staff_id_fkey/, "Staf ini ada payslip, jadi rekodnya kekal. Tekan Edit dan tukar kepada dah berhenti."],
  [/JWT|session|row-level security/i, "Sesi dah tamat. Log masuk semula."],
  [/fetch|network/i, "Tak dapat sambung. Semak internet dan cuba lagi."],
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
      toast.error(KNOWN.find(([r]) => r.test(text))?.[1] ?? (db ? "Tak dapat simpan. Semak maklumat dan cuba lagi." : text));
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
        {open && <div className="p-5 sm:p-6"><div className="mb-4 flex items-center justify-between gap-3"><h2 className="text-xl font-semibold">{title}</h2><button type="button" className="btn btn-icon -mr-2" aria-label="Tutup" onClick={close}><X className="size-5" /></button></div>{children(close)}</div>}
      </dialog>
    </>
  );
}

export function Confirm({ title, text, action, button, className, label, busy }: { title: string; text: string; action: () => void; button: React.ReactNode; className?: string; label?: string; busy?: boolean }) {
  return (
    <Dialog title={title} button={button} className={className} label={label}>
      {(close) => <><p className="text-dim">{text}</p><div className="mt-5 flex justify-end gap-2"><button type="button" className="btn" onClick={close}>Batal</button><button type="button" className="btn bg-bad! text-bg!" disabled={busy} onClick={() => { close(); action(); }}>Padam</button></div></>}
    </Dialog>
  );
}
