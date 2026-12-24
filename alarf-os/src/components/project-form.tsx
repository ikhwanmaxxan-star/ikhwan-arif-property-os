"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { STATUSES, TYPES, readRM, today, type Status } from "@/lib/calc";
import { createClient } from "@/lib/supabase/client";
import type { Owner, Project } from "@/lib/types";
import { Field, Money, ok, useSave } from "./ui";

export function ProjectForm({ owners, project: p }: { owners: Owner[]; project?: Project }) {
  const router = useRouter(), { busy, run } = useSave(), [status, setStatus] = useState<Status>(p?.status ?? "Deal"), [owner, setOwner] = useState(p?.owner_id ?? "");
  const sold = status === "Terjual";
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget), text = (k: string) => String(f.get(k) ?? "").trim() || null;
    const price = (k: string, label: string) => { const t = text(k); if (!t) return null; const n = readRM(t); if (n === null) throw new Error(`${label} tak sah. Contoh: 250,000`); return n; };
    run(async () => {
      const db = createClient();
      const row = {
        name: text("name"), area: text("area"), address: text("address"), property_type: text("property_type"), status, notes: text("notes"),
        deal_price: price("deal_price", "Harga bersih owner"), target_price: price("target_price", "Harga sasaran"), reno_budget: price("reno_budget", "Bajet reno"), sale_price: sold ? price("sale_price", "Harga jual") : null,
        deal_date: text("deal_date"), agreement_signed: text("agreement_signed"), poa_signed: text("poa_signed"), ...(sold ? {} : { spa_date: null, loan_date: null, paid_date: null }), agreement_end: text("agreement_end"), poa_end: text("poa_end"), listed_date: text("listed_date"), ready_date: text("ready_date"), sold_date: sold ? text("sold_date") : null, owner_id: owner && owner !== "new" ? owner : null,
      };
      if (!row.name) throw new Error("Masukkan nama projek.");
      if (row.deal_price === null) throw new Error("Masukkan harga bersih owner.");
      if (row.reno_budget === 0) throw new Error("Bajet reno mesti lebih daripada 0. Kosongkan kalau belum ada bajet.");
      if (sold && (!row.sale_price || !row.sold_date)) throw new Error("Projek terjual perlukan harga jual dan tarikh terjual.");
      if (row.sold_date && [row.deal_date, row.listed_date].some((d) => d && d > row.sold_date!)) throw new Error("Tarikh terjual tak boleh lebih awal daripada tarikh deal atau tarikh iklan.");
      if (row.deal_date && row.ready_date && row.ready_date < row.deal_date) throw new Error("Tarikh siap renovation tak boleh lebih awal daripada tarikh deal.");
      if (row.deal_date && [row.agreement_end, row.poa_end].some((d) => d && d < row.deal_date!)) throw new Error("Tarikh tamat agreement atau PA tak boleh lebih awal daripada tarikh deal.");
      if ((row.agreement_signed && row.agreement_end && row.agreement_signed > row.agreement_end) || (row.poa_signed && row.poa_end && row.poa_signed > row.poa_end)) throw new Error("Tarikh sign tak boleh lebih lewat daripada tarikh tamat.");
      if (owner === "new") {
        if (!text("owner_name")) throw new Error("Masukkan nama owner baru.");
        const made = await ok(db.from("owners").insert({ name: text("owner_name"), phone: text("owner_phone") }).select("id").single());
        row.owner_id = made!.id; setOwner(made!.id);
      }
      const id = p ? (await ok(db.from("projects").update(row).eq("id", p.id).select("id").single()))!.id : (await ok(db.from("projects").insert(row).select("id").single()))!.id;
      router.push(`/projek/${id}`);
    }, p ? "Projek dikemas kini" : "Projek ditambah");
  };
  return (
    <form onSubmit={submit} className="grid max-w-3xl gap-10">
      <section className="grid gap-4 sm:grid-cols-2">
        <Field label="Nama projek" hint="Contoh: Teres Taman Seri Bangi"><input name="name" required maxLength={120} defaultValue={p?.name} className="field" /></Field>
        <Field label="Kawasan" hint="Dipaparkan pada poster"><input name="area" maxLength={80} defaultValue={p?.area ?? ""} className="field" /></Field>
        <Field label="Jenis rumah"><select name="property_type" defaultValue={p?.property_type ?? ""} className="field"><option value="">Pilih</option>{TYPES.map((t) => <option key={t}>{t}</option>)}</select></Field>
        <Field label="Status"><select value={status} onChange={(e) => setStatus(e.target.value as Status)} className="field">{STATUSES.map((s) => <option key={s}>{s}</option>)}</select></Field>
        <Field label="Alamat penuh" hint="Untuk rekod kau sahaja" className="sm:col-span-2"><input name="address" maxLength={500} defaultValue={p?.address ?? ""} className="field" /></Field>
      </section>
      <section className="grid gap-4 sm:grid-cols-2"><h2 className="text-xl font-semibold sm:col-span-2">Harga dan tarikh</h2>
        <Field label="Harga bersih owner" hint="Jumlah yang owner dapat bila rumah terjual"><Money name="deal_price" required defaultValue={p?.deal_price} /></Field>
        <Field label="Tarikh deal"><input type="date" name="deal_date" defaultValue={p ? (p.deal_date ?? "") : today()} className="field" /></Field>
        <Field label="Harga sasaran" hint="Untuk anggaran untung sebelum terjual"><Money name="target_price" defaultValue={p?.target_price ?? ""} /></Field>
        <Field label="Tarikh siap renovation" hint="Masa terjual dikira dari sini sampai booking"><input type="date" name="ready_date" defaultValue={p?.ready_date ?? ""} className="field" /></Field>
        <Field label="Tarikh mula iklan" hint="Kalau iklan bermula selepas rumah siap, kiraan ikut tarikh ini"><input type="date" name="listed_date" defaultValue={p?.listed_date ?? ""} className="field" /></Field>
        <Field label="Bajet reno" hint="Amaran keluar bila belanja reno cecah 80%" className="sm:col-span-2"><Money name="reno_budget" defaultValue={p?.reno_budget ?? ""} /></Field>
        {sold && <><Field label="Harga jual"><Money name="sale_price" required defaultValue={p?.sale_price ?? ""} /></Field><Field label="Tarikh terjual" hint="Tarikh pembeli booking"><input type="date" name="sold_date" required defaultValue={p?.sold_date ?? today()} className="field" /></Field></>}
      </section>
      <section className="grid gap-4 sm:grid-cols-2"><h2 className="text-xl font-semibold sm:col-span-2">Agreement dan power of attorney</h2>
        <Field label="Tarikh sign mutual agreement" hint="Untuk kira dah berapa lama unit ini belum terjual"><input type="date" name="agreement_signed" defaultValue={p?.agreement_signed ?? ""} className="field" /></Field>
        <Field label="Tarikh sign power of attorney"><input type="date" name="poa_signed" defaultValue={p?.poa_signed ?? ""} className="field" /></Field>
        <Field label="Agreement tamat" hint="Dashboard beri amaran 60 hari sebelum tamat"><input type="date" name="agreement_end" defaultValue={p?.agreement_end ?? ""} className="field" /></Field>
        <Field label="Power of attorney tamat"><input type="date" name="poa_end" defaultValue={p?.poa_end ?? ""} className="field" /></Field>
      </section>
      <section className="grid gap-4 sm:grid-cols-2"><h2 className="text-xl font-semibold sm:col-span-2">Owner dan nota</h2>
        <Field label="Owner rumah" className="sm:col-span-2"><select value={owner} onChange={(e) => setOwner(e.target.value)} className="field"><option value="">Belum dipilih</option><option value="new">Tambah owner baru</option>{owners.map((o) => <option key={o.id} value={o.id}>{o.name}{o.phone ? ` (${o.phone})` : ""}</option>)}</select></Field>
        {owner === "new" && <><Field label="Nama owner"><input name="owner_name" maxLength={160} className="field" /></Field><Field label="Telefon owner"><input name="owner_phone" type="tel" maxLength={30} className="field" /></Field></>}
        <Field label="Nota" className="sm:col-span-2"><textarea name="notes" rows={3} maxLength={4000} defaultValue={p?.notes ?? ""} className="field" /></Field>
      </section>
      <div className="flex gap-2"><button className="btn btn-main" disabled={busy}>{busy ? "Menyimpan…" : "Simpan projek"}</button><button type="button" className="btn" onClick={() => router.back()}>Batal</button></div>
    </form>
  );
}
