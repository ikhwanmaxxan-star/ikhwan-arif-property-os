"use client";

import Link from "next/link";
import { Check, Pencil } from "lucide-react";
import { SALE_STEPS, day, saleStep, today } from "@/lib/calc";
import { createClient } from "@/lib/supabase/client";
import type { Project } from "@/lib/types";
import { Dialog, Field, ok, useSave } from "./ui";

const STEPS = [["agreement_signed", "Sign agreement"], ["ready_date", "Siap renovation"], ...SALE_STEPS] as const;
type Key = Exclude<(typeof STEPS)[number][0], "sold_date">;
const HINT: Partial<Record<Key, string>> = { agreement_signed: "Tarikh mutual agreement ditandatangani", ready_date: "Masa terjual dikira dari sini sampai booking" };

function StepForm({ p, k, label, close }: { p: Project; k: Key; label: string; close: () => void }) {
  const { busy, run } = useSave(), afterSale = k !== "agreement_signed" && k !== "ready_date";
  const save = (value: string | null) => run(async () => {
    if (value && value > today()) throw new Error("Tarikh tak boleh lebih lewat daripada hari ini. Tandakan bila ia dah berlaku.");
    if (value && afterSale && value < p.sold_date!) throw new Error("Tarikh ini tak boleh lebih awal daripada tarikh booking.");
    if (value && k === "agreement_signed" && p.sold_date && value > p.sold_date) throw new Error("Tarikh sign agreement tak boleh lebih lewat daripada tarikh booking.");
    await ok(createClient().from("projects").update({ [k]: value }).eq("id", p.id).select("id").single());
  }, value ? `${label} ditandakan` : `${label} dikosongkan`, close);
  return (
    <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); save(String(new FormData(e.currentTarget).get("date"))); }}>
      <Field label={`Tarikh ${label}`} hint={HINT[k]}><input type="date" name="date" required min={afterSale ? p.sold_date! : undefined} max={today()} defaultValue={p[k] ?? today()} className="field" /></Field>
      <div className="flex flex-wrap gap-2"><button className="btn btn-main" disabled={busy}>Simpan tarikh</button>{p[k] && <button type="button" className="btn" disabled={busy} onClick={() => save(null)}>Kosongkan</button>}</div>
    </form>
  );
}

/** The whole project, from signing to money received, each step marked with its date. */
export function SaleSteps({ p }: { p: Project }) {
  const at = saleStep(p), next = STEPS.findIndex(([k]) => !p[k]);
  return (
    <section aria-label="Kemajuan projek" className="panel mt-5 p-6 sm:p-8">
      <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2"><h2 className="font-medium">Kemajuan projek</h2>{at && <p className={`text-sm font-semibold ${at.received ? "text-good" : "text-lamp"}`}>{at.received ? "Duit dah masuk" : `Duit belum masuk, ${at.days} hari sejak booking`}</p>}</div>
      <ol className="grid gap-x-3 gap-y-4 sm:grid-cols-3 lg:grid-cols-6">{STEPS.map(([k, label], i) => {
        const date = p[k], look = date ? "btn btn-icon lg:-ml-3" : "btn px-4!";
        return (
          <li key={k} className={`flex items-center justify-between gap-2 border-t-2 pt-3 lg:flex-col lg:items-start lg:justify-start ${date ? "border-lamp" : i === next ? "border-field" : "border-line"}`}>
            <div className="min-w-0"><p className="flex items-center gap-1.5 font-medium">{label}{date && <Check className="size-4 shrink-0 text-lamp" aria-label="siap" />}</p><p className="text-sm text-dim">{date ? day(date) : "Belum"}</p></div>
            {k === "sold_date" ? <Link href={`/projek/${p.id}/edit`} aria-label={`${date ? "Ubah" : "Tandakan"} ${label}`} className={look}>{date ? <Pencil className="size-4" /> : "Tandakan"}</Link>
              : (at || k === "agreement_signed" || k === "ready_date") && <Dialog title={label} label={`${date ? "Ubah" : "Tandakan"} ${label}`} className={look} button={date ? <Pencil className="size-4" /> : "Tandakan"}>{(close) => <StepForm p={p} k={k} label={label} close={close} />}</Dialog>}
          </li>);
      })}</ol>
      {!at ? <p className="mt-5 text-[13px] text-dim">Bila pembeli booking, tekan Tandakan pada Booking, tukar status kepada Terjual, dan isi harga jual serta tarikhnya.</p>
        : !at.received && <p className="mt-5 text-[13px] text-dim">Pembeli bayar tunai? Langkau Loan lulus. Kalau pembeli tarik diri, tekan Edit dan tukar status kepada Untuk Dijual.</p>}
    </section>
  );
}
