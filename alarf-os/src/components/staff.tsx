"use client";

import { useState } from "react";
import Link from "next/link";
import { FileDown, Pencil, Plus, Trash2, XCircle } from "lucide-react";
import { day, readRM, rm, today } from "@/lib/calc";
import { DEDUCTIONS, EARNINGS, EMPLOYER, monthName, monthsBack, pay, ps, startLines, type Line } from "@/lib/payslip";
import { createClient } from "@/lib/supabase/client";
import type { Payslip, Staff } from "@/lib/types";
import { METHODS } from "@/lib/voucher";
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
        if (!text("name")) throw new Error("Masukkan nama staf.");
        if (basic === null) throw new Error("Gaji pokok tak sah. Contoh: 2,500");
        const row = { ...Object.fromEntries(["name", "ic", "position", "phone", "joined_on", "epf_no", "socso_no", "tax_no", "bank", "account"].map((k) => [k, text(k)])), basic, active: f.get("active") !== "tidak" }, db = createClient();
        await ok(s ? db.from("staff").update(row).eq("id", s.id) : db.from("staff").insert(row));
      }, "Staf disimpan", close);
    }}>
      <Field label="Nama penuh" className="sm:col-span-2"><input name="name" required maxLength={160} defaultValue={s?.name} className="field" /></Field>
      {input("ic", "No. IC", 30)}{input("position", "Jawatan", 80)}
      <Field label="Gaji pokok sebulan" hint="Kosongkan kalau komisen sahaja"><Money name="basic" defaultValue={s?.basic || ""} /></Field>
      {input("joined_on", "Tarikh mula kerja", 10, { type: "date" })}
      {input("bank", "Bank", 60)}{input("account", "No. akaun bank", 40, { inputMode: "numeric" })}
      {input("epf_no", "No. KWSP", 30)}{input("socso_no", "No. PERKESO", 30)}
      {input("tax_no", "No. cukai pendapatan", 30)}{input("phone", "Telefon", 30, { type: "tel" })}
      {s && <Field label="Status"><select name="active" defaultValue={s.active ? "ya" : "tidak"} className="field"><option value="ya">Masih bekerja</option><option value="tidak">Dah berhenti</option></select></Field>}
      <button className="btn btn-main sm:col-span-2" disabled={busy}>Simpan staf</button>
    </form>
  );
}

function Lines({ title, hint, rows, set }: { title: string; hint?: string; rows: Draft[]; set: (r: Draft[]) => void }) {
  const edit = (i: number, k: keyof Draft, v: string) => set(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  return (
    <fieldset className="min-w-0"><legend className="text-sm font-semibold">{title}</legend>{hint && <p className="text-[13px] text-dim">{hint}</p>}
      <div className="mt-2 grid gap-2">{rows.map((r, i) => <div key={i} className="grid grid-cols-[1.2fr_1fr] gap-2"><input aria-label={`${title}, butiran ${i + 1}`} maxLength={60} placeholder="Butiran" value={r.label} onChange={(e) => edit(i, "label", e.target.value)} className="field" /><Money aria-label={`${title}, ${r.label || `jumlah ${i + 1}`}`} placeholder="0.00" value={r.amount} onChange={(e) => edit(i, "amount", e.target.value)} /></div>)}</div>
      {rows.length < 12 && <button type="button" className="mt-1 inline-flex min-h-11 items-center gap-1.5 text-sm text-dim hover:text-ink" onClick={() => set([...rows, { label: "", amount: "" }])}><Plus className="size-4" />Tambah baris {title.toLowerCase()}</button>}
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
    if (amount === null) throw new Error(`Jumlah ${label || "satu baris"} tak sah. Contoh: 250.50`);
    if (!amount) return [];
    if (!label) throw new Error("Ada jumlah tanpa butiran. Tulis untuk apa.");
    return [{ label, amount }];
  });
  const loose = (rows: Draft[]) => rows.map((r) => ({ label: r.label, amount: readRM(r.amount) ?? 0 })), t = pay(readRM(basic) ?? 0, loose(earnings), loose(deductions));
  return (
    <form className="grid gap-6" onSubmit={(e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget), text = (k: string) => String(f.get(k) ?? "").trim() || null;
      run(async () => {
        const base = basic.trim() ? readRM(basic) : 0;
        if (base === null) throw new Error("Gaji pokok tak sah. Contoh: 2,500");
        if (t.net < 0) throw new Error("Potongan melebihi gaji kasar. Semak semula jumlahnya.");
        await ok(createClient().from("payslips").insert({ staff_id: s.id, month, paid_on: text("paid_on"), method: text("method"), reference: text("reference"), notes: text("notes"), basic: base, earnings: read(earnings), deductions: read(deductions), employer: read(employer) }));
      }, `Payslip ${monthName(month)} dibuat`, close);
    }}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Gaji untuk bulan"><select value={month} onChange={(e) => setMonth(e.target.value)} className="field">{months.map((m) => <option key={m} value={m} disabled={taken.has(m)}>{monthName(m)}{taken.has(m) ? " (dah ada)" : ""}</option>)}</select></Field>
        <Field label="Tarikh bayaran"><input type="date" name="paid_on" required defaultValue={today()} className="field" /></Field>
        <Field label="Cara bayaran"><select name="method" defaultValue={last?.method ?? METHODS[0]} className="field">{METHODS.map((m) => <option key={m}>{m}</option>)}</select></Field>
        <Field label="No. rujukan transfer"><input name="reference" maxLength={80} className="field" /></Field>
        <Field label="Gaji pokok"><Money value={basic} onChange={(e) => setBasic(e.target.value)} /></Field>
      </div>
      <Lines title="Pendapatan lain" rows={earnings} set={setEarnings} />
      <Lines title="Potongan" hint={last ? "Disalin daripada payslip terakhir. Semak dulu." : "Ikut jumlah rasmi KWSP, PERKESO dan LHDN. Kosongkan yang tak berkenaan."} rows={deductions} set={setDeductions} />
      {last && t.gross !== last.gross && <p role="status" className="rounded-xl bg-raised px-4 py-3 text-sm text-lamp">Gaji kasar berubah daripada {rm(last.gross)} kepada {rm(t.gross)}. Semak semula KWSP, PERKESO, SIP dan PCB, termasuk caruman majikan.</p>}
      <Lines title="Caruman majikan" hint="Dibayar syarikat, tak ditolak daripada gaji staf" rows={employer} set={setEmployer} />
      <Field label="Nota"><input name="notes" maxLength={300} className="field" /></Field>
      <div className="flex flex-wrap items-end justify-between gap-3 border-t border-line pt-5"><p className="num text-sm text-dim">Kasar {rm(t.gross)}, potongan {rm(t.deducted)}</p><p className="text-right"><span className="block text-sm text-dim">Gaji bersih</span><span data-testid="net" className={`figure mt-1 block text-3xl ${t.net < 0 ? "text-bad" : ""}`}>{rm(t.net)}</span></p></div>
      <p className="text-[13px] text-dim">Payslip yang dah dibuat tak boleh diubah atau dipadam, hanya dibatalkan.</p>
      <button className="btn btn-main" disabled={busy}>{busy ? "Menyimpan…" : "Buat payslip"}</button>
    </form>
  );
}

function Slip({ p }: { p: Payslip }) {
  const { busy, run } = useSave(), dead = Boolean(p.voided_at), name = `${ps(p.no)}`;
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
      <div className="min-w-0 flex-1 basis-52"><p className={`num font-medium ${dead ? "text-dim line-through" : ""}`}>{monthName(p.month)} · {rm(p.net)}</p><p className="text-sm break-words text-dim">{dead ? `${name}. Dibatalkan: ${p.void_reason}` : `${name} · dibayar ${day(p.paid_on)}`}</p></div>
      <div className="flex items-center gap-1">
        <a href={`/payslip?id=${p.id}`} target="_blank" rel="noreferrer" className="btn" aria-label={`PDF ${name}`}><FileDown className="size-4" />PDF</a>
        {!dead && <Dialog title={`Batalkan ${name}?`} label={`Batalkan ${name}`} className="btn btn-icon" button={<XCircle className="size-4" />}>{(close) => (
          <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); const why = String(new FormData(e.currentTarget).get("why")).trim(); run(async () => { if (!why) throw new Error("Tulis sebab dibatalkan."); await ok(createClient().from("payslips").update({ voided_at: new Date().toISOString(), void_reason: why }).eq("id", p.id)); }, "Payslip dibatalkan", close); }}>
            <p className="text-dim">Payslip ini kekal dalam rekod dengan tanda BATAL. Lepas itu kau boleh buat yang baru untuk {monthName(p.month)}.</p>
            <Field label="Sebab dibatalkan"><input name="why" required maxLength={300} className="field" /></Field>
            <button className="btn bg-bad! text-bg!" disabled={busy}>Batalkan payslip</button>
          </form>)}</Dialog>}
      </div>
    </li>
  );
}

export function StaffList({ list, hasLogo }: { list: Row[]; hasLogo: boolean }) {
  const { busy, run } = useSave();
  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><p className="max-w-md text-sm text-dim">{hasLogo ? "Payslip guna nama, SSM, alamat dan logo dari Tetapan." : <>Logo belum ada. <Link href="/tetapan" className="text-ink underline underline-offset-4">Muat naik logo dalam Tetapan</Link> supaya ia keluar pada payslip.</>}</p>
        <Dialog title="Staf baru" button={<><Plus className="size-4" />Staf baru</>} className="btn btn-main">{(close) => <StaffForm close={close} />}</Dialog></div>
      {!list.length && <p className="panel px-5 py-12 text-center text-dim">Belum ada staf. Tambah staf dulu, kemudian buat payslip setiap bulan di sini.</p>}
      <div className="grid gap-5">{list.map((s) => (
        <article key={s.id} aria-label={s.name} className="panel p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1 basis-56"><h2 className="text-lg font-semibold break-words">{s.name}</h2><p className="num text-sm break-words text-dim">{[!s.active && "Dah berhenti", s.position, s.basic ? `gaji pokok ${rm(s.basic)}` : "tiada gaji pokok"].filter(Boolean).join(" · ")}</p></div>
            <div className="flex flex-wrap items-center gap-1">{s.active && <Dialog title={`Payslip ${s.name}`} className="btn btn-main" button={<><Plus className="size-4" />Buat payslip</>}>{(close) => <PayslipForm s={s} close={close} />}</Dialog>}
              <Dialog title="Edit staf" label={`Edit ${s.name}`} className="btn btn-icon" button={<Pencil className="size-4" />}>{(close) => <StaffForm s={s} close={close} />}</Dialog>
              {!s.slips.length && <Confirm title="Padam staf ini?" text={s.name} label={`Padam ${s.name}`} busy={busy} className="btn btn-icon" button={<Trash2 className="size-4" />} action={() => run(() => ok(createClient().from("staff").delete().eq("id", s.id)), "Staf dipadam")} />}</div>
          </div>
          {s.slips.length ? <ul className="mt-4 divide-y divide-line border-t border-line">{s.slips.map((p) => <Slip key={p.id} p={p} />)}</ul> : <p className="mt-4 border-t border-line pt-4 text-sm text-dim">Belum ada payslip.</p>}
          {s.slips.filter((p) => !p.voided_at).length > 1 && <a href={`/payslip?staf=${s.id}`} target="_blank" rel="noreferrer" className="btn mt-3"><FileDown className="size-4" />Semua payslip dalam satu PDF</a>}
        </article>))}</div>
    </>
  );
}
