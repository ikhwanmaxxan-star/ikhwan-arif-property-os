"use client";

import { Check, Pencil } from "lucide-react";
import { SALE_STEPS, day, saleStep, today } from "@/lib/calc";
import { createClient } from "@/lib/supabase/client";
import type { Project } from "@/lib/types";
import { Dialog, Field, ok, useSave } from "./ui";

type Key = "spa_date" | "loan_date" | "paid_date";
function StepForm({ p, k, label, close }: { p: Project; k: Key; label: string; close: () => void }) {
  const { busy, run } = useSave();
  const save = (value: string | null) => run(async () => {
    if (value && value > today()) throw new Error("Tarikh tak boleh lebih lewat daripada hari ini. Tandakan bila ia dah berlaku.");
    if (value && value < p.sold_date!) throw new Error("Tarikh ini tak boleh lebih awal daripada tarikh booking.");
    await ok(createClient().from("projects").update({ [k]: value }).eq("id", p.id).select("id").single());
  }, value ? `${label} ditandakan` : `${label} dikosongkan`, close);
  return (
    <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); save(String(new FormData(e.currentTarget).get("date"))); }}>
      <Field label={`Tarikh ${label}`}><input type="date" name="date" required min={p.sold_date!} max={today()} defaultValue={p[k] ?? today()} className="field" /></Field>
      <div className="flex flex-wrap gap-2"><button className="btn btn-main" disabled={busy}>Simpan tarikh</button>{p[k] && <button type="button" className="btn" disabled={busy} onClick={() => save(null)}>Kosongkan</button>}</div>
    </form>
  );
}

/** Booking to money received, each marked with its date. */
export function SaleSteps({ p }: { p: Project }) {
  const at = saleStep(p);
  if (!at) return null;
  return (
    <section aria-label="Kemajuan jualan" className="panel mt-5 p-6 sm:p-8">
      <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2"><h2 className="font-medium">Kemajuan jualan</h2><p className={`text-sm font-semibold ${at.received ? "text-good" : "text-lamp"}`}>{at.received ? "Duit dah masuk" : `Duit belum masuk, ${at.days} hari sejak booking`}</p></div>
      <ol className="grid gap-3 sm:grid-cols-4">{SALE_STEPS.map(([k, label]) => {
        const date = p[k];
        return (
          <li key={k} className={`flex items-center justify-between gap-3 border-t-2 pt-3 ${date ? "border-lamp" : "border-line"}`}>
            <div className="min-w-0"><p className="flex items-center gap-1.5 font-medium">{label}{date && <Check className="size-4 text-lamp" aria-label="siap" />}</p><p className="text-sm text-dim">{date ? day(date) : "Belum"}</p></div>
            {k !== "sold_date" && <Dialog title={label} label={`${date ? "Ubah" : "Tandakan"} ${label}`} className={date ? "btn btn-icon" : "btn"} button={date ? <Pencil className="size-4" /> : "Tandakan"}>{(close) => <StepForm p={p} k={k} label={label} close={close} />}</Dialog>}
          </li>);
      })}</ol>
      {!at.received && <p className="mt-5 text-[13px] text-dim">Pembeli bayar tunai? Langkau Loan lulus. Kalau pembeli tarik diri, tekan Edit dan tukar status kepada Untuk Dijual.</p>}
    </section>
  );
}
