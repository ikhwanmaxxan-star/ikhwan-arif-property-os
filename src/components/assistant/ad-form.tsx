"use client";

import { useState } from "react";
import { CheckCircle2, MessageCircle } from "lucide-react";
import { FormErrors, readForm, SubmitButton, TextField, useFormAction } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import { sendAdLead } from "@/lib/actions/ad-page";
import { whatsappUrl } from "@/lib/format";

/** What someone sees after tapping the ad. The lead is saved first, then WhatsApp opens. */
export function AdForm({ token, owner, phone }: { token: string; owner: string; phone: string | null }) {
  const { pending, errors, run } = useFormAction();
  const [chat, setChat] = useState<string | null>(null);
  if (chat !== null) return (
    <div role="status" className="rounded-2xl border bg-card p-6 text-center shadow-sm">
      <CheckCircle2 className="mx-auto size-9 text-ok" /><p className="mt-3 text-lg font-bold">Terima kasih!</p>
      <p className="mt-1 text-sm text-muted-foreground">{chat ? "WhatsApp akan terbuka. Kalau tidak, tekan butang di bawah." : `${owner} akan hubungi anda.`}</p>
      {chat && <Button asChild className="mt-5 h-12 w-full rounded-xl text-base"><a href={chat}><MessageCircle />Buka WhatsApp</a></Button>}
    </div>
  );
  return (
    <FormErrors errors={errors}>
      <form noValidate className="space-y-4 rounded-2xl border bg-card p-5 shadow-sm" onSubmit={(e) => {
        e.preventDefault();
        const v = readForm(e.currentTarget), about = String(v.about ?? "").trim();
        run(() => sendAdLead(token, v), () => {
          const url = phone ? whatsappUrl(phone, `Salam ${owner}, saya ${String(v.name).trim()} dari iklan Facebook.${about ? ` ${about}` : ""}`) : "";
          setChat(url);
          if (url) window.location.assign(url);
        });
      }}>
        <TextField name="name" label="Nama" required autoComplete="name" maxLength={160} />
        <TextField name="phone" label="Nombor telefon" type="tel" required autoComplete="tel" maxLength={30} />
        <TextField name="about" label="Hartanah / kawasan (kalau ada)" autoComplete="off" maxLength={300} />
        <div className="hidden" aria-hidden><input name="website" tabIndex={-1} autoComplete="off" defaultValue="" /></div>
        <SubmitButton pending={pending} className="h-12 w-full rounded-xl text-base"><MessageCircle />Terus ke WhatsApp</SubmitButton>
        <p className="text-center text-xs text-muted-foreground">Nama dan nombor anda disimpan oleh {owner} untuk hubungi anda tentang hartanah sahaja.</p>
      </form>
    </FormErrors>
  );
}
