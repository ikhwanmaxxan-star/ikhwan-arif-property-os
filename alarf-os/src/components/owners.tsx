"use client";

import { useState } from "react";
import Link from "next/link";
import { MessageCircle, Pencil, Plus, Trash2 } from "lucide-react";
import { rm, waLink } from "@/lib/calc";
import { createClient } from "@/lib/supabase/client";
import type { Owner } from "@/lib/types";
import { Confirm, Dialog, Field, ok, useSave } from "./ui";

type Row = Owner & { deals: { id: string; no: number; name: string; deal_price: number }[] };

function OwnerForm({ o, close }: { o?: Owner; close: () => void }) {
  const { busy, run } = useSave();
  return (
    <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget), row = Object.fromEntries(["name", "phone", "email", "notes"].map((k) => [k, String(f.get(k)).trim() || null]));
      run(async () => { if (!row.name) throw new Error("Masukkan nama owner."); const db = createClient(); await ok(o ? db.from("owners").update(row).eq("id", o.id) : db.from("owners").insert(row)); }, "Owner disimpan", close);
    }}>
      <Field label="Nama" className="sm:col-span-2"><input name="name" required autoFocus maxLength={160} defaultValue={o?.name} className="field" /></Field>
      <Field label="Telefon"><input name="phone" type="tel" maxLength={30} defaultValue={o?.phone ?? ""} className="field" /></Field>
      <Field label="Email"><input name="email" type="email" maxLength={200} defaultValue={o?.email ?? ""} className="field" /></Field>
      <Field label="Nota" className="sm:col-span-2"><textarea name="notes" rows={3} maxLength={4000} defaultValue={o?.notes ?? ""} className="field" /></Field>
      <button className="btn btn-main sm:col-span-2" disabled={busy}>Simpan owner</button>
    </form>
  );
}

export function Owners({ list }: { list: Row[] }) {
  const { busy, run } = useSave(), [q, setQ] = useState("");
  const digits = q.replace(/\D/g, ""), words = q.toLowerCase().trim();
  const shown = list.filter((o) => !words || [o.name, o.email, o.notes, ...o.deals.map((d) => d.name)].some((t) => t?.toLowerCase().includes(words)) || (digits.length > 2 && o.phone?.replace(/\D/g, "").includes(digits)));
  return (
    <>
      <div className="mb-5 flex gap-2"><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari nama, telefon atau projek" aria-label="Cari owner" className="field max-w-md" /><Dialog title="Owner baru" button={<><Plus className="size-4" />Owner baru</>} className="btn btn-main min-h-11!">{(close) => <OwnerForm close={close} />}</Dialog></div>
      {shown.length ? <ul className="panel divide-y divide-line px-4 sm:px-5">{shown.map((o) => { const wa = waLink(o.phone); return (
        <li key={o.id} className="flex items-start gap-3 py-4">
          <div className="min-w-0 flex-1"><p className="font-semibold break-words">{o.name}</p><p className="text-sm break-words text-dim">{[o.phone, o.email].filter(Boolean).join(" · ") || "Tiada nombor telefon"}</p>
            {o.deals.map((d) => <p key={d.id} className="mt-1 text-sm"><Link href={`/projek/${d.id}`} className="underline underline-offset-4">Projek {d.no}, {d.name}</Link> <span className="num text-dim">deal {rm(d.deal_price)}</span></p>)}
            {o.notes && <p className="mt-1.5 text-sm break-words whitespace-pre-wrap text-dim">{o.notes}</p>}</div>
          <div className="-mr-2 flex">{wa && <a href={wa} target="_blank" rel="noreferrer" className="btn btn-icon" aria-label={`WhatsApp ${o.name}`} title="WhatsApp"><MessageCircle className="size-4" /></a>}
            <Dialog title="Edit owner" button={<Pencil className="size-4" />} label="Edit owner" className="btn btn-icon">{(close) => <OwnerForm o={o} close={close} />}</Dialog>
            <Confirm title="Padam owner ini?" text={`${o.name}. Projek yang berkaitan kekal, cuma tanpa nama owner.`} label="Padam owner" busy={busy} className="btn btn-icon" button={<Trash2 className="size-4" />} action={() => run(() => ok(createClient().from("owners").delete().eq("id", o.id)), "Owner dipadam")} /></div>
        </li>); })}</ul> : <p className="panel px-5 py-12 text-center text-dim">{list.length ? "Tiada owner yang sepadan dengan carian." : "Belum ada owner. Tambah di sini, atau semasa kau buat projek baru."}</p>}
    </>
  );
}
