"use client";

import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { removeFiles, upload } from "@/lib/files";
import { createClient } from "@/lib/supabase/client";
import type { Settings } from "@/lib/types";
import { Field, ok, useSave } from "./ui";

export function SettingsForm({ s }: { s: Settings }) {
  const { busy, run } = useSave(), router = useRouter();
  return (
    <div className="grid max-w-xl gap-8">
      <form className="grid gap-4" onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget), text = (k: string) => String(f.get(k)).trim() || null, file = f.get("logo") as File;
        run(async () => {
          if (!text("company")) throw new Error("Masukkan nama syarikat.");
          const db = createClient(), { data } = await db.auth.getUser(), logo = file?.size ? await upload(file, "logo") : null;
          await ok(db.from("settings").upsert({ user_id: data.user?.id, company: text("company"), phone: text("phone"), handle: text("handle"), ssm: text("ssm"), address: text("address"), bank_name: text("bank_name"), bank_account: text("bank_account"), logo_path: logo ?? s.logo_path }));
          if (logo) await removeFiles([s.logo_path]);
        }, "Tetapan disimpan");
      }}>
        <p className="text-dim">Nama, telefon, medsos dan logo keluar pada poster. SSM dan alamat hanya di Dashboard, voucher dan payslip. Akaun bank hanya di Dashboard dan voucher.</p>
        <Field label="Nama syarikat"><input name="company" required maxLength={80} defaultValue={s.company} className="field" /></Field>
        <Field label="Telefon"><input name="phone" type="tel" maxLength={30} defaultValue={s.phone ?? ""} className="field" /></Field>
        <Field label="Akaun medsos" hint="Contoh: @alarfproperty"><input name="handle" maxLength={60} defaultValue={s.handle ?? ""} className="field" /></Field>
        <Field label="No. SSM"><input name="ssm" maxLength={60} defaultValue={s.ssm ?? ""} className="field" /></Field>
        <Field label="Alamat"><textarea name="address" rows={3} maxLength={300} defaultValue={s.address ?? ""} className="field" /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Bank"><input name="bank_name" maxLength={60} defaultValue={s.bank_name ?? ""} className="field" /></Field>
          <Field label="No. akaun bank"><input name="bank_account" inputMode="numeric" maxLength={40} defaultValue={s.bank_account ?? ""} className="field" /></Field>
        </div>
        <Field label="Logo" hint="Keluar pada poster, voucher dan payslip. PNG tanpa latar belakang paling sesuai"><input name="logo" type="file" accept="image/png,image/jpeg,image/webp" className="field text-sm!" /></Field>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {s.logo && <img src={s.logo} alt="Logo sekarang" className="h-16 w-fit rounded-[10px] bg-white object-contain p-2" />}
        <button className="btn btn-main justify-self-start" disabled={busy}>Simpan tetapan</button>
      </form>
      <button type="button" className="btn justify-self-start" onClick={async () => { await createClient().auth.signOut(); router.replace("/login"); router.refresh(); }}><LogOut className="size-4" />Log keluar</button>
    </div>
  );
}
