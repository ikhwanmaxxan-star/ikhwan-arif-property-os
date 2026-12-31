"use client";

import { useRef, useState } from "react";
import { CheckCircle2, Lock, MessageCircle } from "lucide-react";
import { FormErrors, readForm, SubmitButton, TextField, useFormAction } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import { sendAdLead } from "@/lib/actions/ad-page";
import { startOwnerPixel } from "./owner-pixel";
import { salePlans, sellerRoles } from "@/lib/assistant/seller-intent";
import { whatsappUrl } from "@/lib/format";

/** What someone sees after tapping the ad. The lead is saved first, then WhatsApp opens. */
function Choices({ name, question, choices, error }: { name: string; question: string; choices: readonly string[]; error?: string }) {
  return (
    <fieldset aria-describedby={error ? name + "-error" : undefined}>
      <legend className="mb-2 text-sm font-semibold">{question}</legend>
      <div className="grid grid-cols-2 gap-2">
        {choices.map(value => <label key={value} className="flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border border-white/20 bg-white/5 px-2.5 py-2 text-[13px] leading-tight has-checked:border-gold has-checked:bg-gold/10 has-checked:text-gold has-focus-visible:ring-2 has-focus-visible:ring-white">
          <input required className="size-4! shrink-0 accent-gold" type="radio" name={name} value={value} />{value}
        </label>)}
      </div>
      {error && <p role="alert" id={name + "-error"} className="mt-1 text-xs text-destructive">{error}</p>}
    </fieldset>
  );
}

export function AdForm({ token, owner, phone, seller = false, creative = "" }: { creative?: string; seller?: boolean; token: string; owner: string; phone: string | null }) {
  const { pending, errors, run } = useFormAction();
  const [chat, setChat] = useState<string | null>(null);
  const tracker = useRef<ReturnType<typeof startOwnerPixel> | null>(null);
  const [decided, setDecided] = useState(false);
  const busy = useRef(false);
  if (chat !== null) return (
    <div role="status" className="rounded-3xl border border-white/15 bg-[#101b36]/95 shadow-[0_24px_70px_-20px_rgb(45_98_255/0.55)] p-6 text-center">
      <CheckCircle2 className="mx-auto size-9 text-ok" /><p className="mt-3 text-lg font-bold">Terima kasih!</p>
      <p className="mt-1 text-sm text-muted-foreground">{chat ? "WhatsApp akan terbuka. Kalau tidak, tekan butang di bawah." : `${owner} akan hubungi anda.`}</p>
      {chat && <Button asChild className="mt-5 h-13 w-full rounded-xl bg-gold text-base font-bold text-gold-foreground hover:bg-gold/90"><a href={chat}><MessageCircle />Buka WhatsApp</a></Button>}
    </div>
  );
  return (
    <FormErrors errors={errors}>
      <form noValidate className="space-y-4 rounded-3xl border border-white/15 bg-[#101b36]/95 shadow-[0_24px_70px_-20px_rgb(45_98_255/0.55)] p-5 sm:p-7 [&_input]:h-12 [&_input]:rounded-xl [&_input]:text-base" onSubmit={(e) => {
        e.preventDefault();
        if (pending || busy.current) return;
        const v = readForm(e.currentTarget), about = String(v.about ?? "").trim();
        busy.current = true;
        run(async () => {
          try {
            return await sendAdLead(token, { ...v, creative }, seller);
          } finally {
            busy.current = false;
          }
        }, () => {
          const measure = seller && !v.website ? tracker.current : null;
          measure?.("Lead");
          const details = seller
            ? ` Saya nak bincang tentang rumah di ${about}.\nPeranan saya: ${v.role}\nPerancangan jualan: ${v.plan}`
            : about ? ` ${about}` : "";
          const url = phone ? whatsappUrl(phone, `Salam ${owner}, saya ${String(v.name).trim()} dari iklan Facebook.${details}`) : "";
          setChat(url);
          if (url) {
            // A handoff request, not a confirmed sent WhatsApp message.
            measure?.("Contact");
            if (measure) window.setTimeout(() => window.location.assign(url), 250);
            else window.location.assign(url);
          }
        });
      }}>
        {seller ? <div><h2 className="text-xl font-bold">{creative === "masa" ? "Bila anda nak jual rumah?" : "Berapa harga rumah anda?"}</h2><p className="mt-1 text-sm text-muted-foreground">Semakan harga percuma untuk pemilik rumah dan wakil yang diberi kuasa. Borang ini bukan untuk ejen.</p></div> : <div><h2 className="text-xl font-bold">Nak jual, beli atau sewa?</h2><p className="mt-1 text-sm text-muted-foreground">Isi nama dan nombor, kita terus sambung di WhatsApp.</p></div>}
        <TextField name="name" label="Nama" required autoComplete="name" maxLength={160} />
        <TextField name="phone" label="Nombor telefon" type="tel" required autoComplete="tel" maxLength={30} />
        <TextField name="about" required={seller} label={seller ? "Lokasi rumah yang nak dijual" : "Hartanah / kawasan (kalau ada)"} placeholder={seller ? "Contoh: Taman Maluri, Cheras" : undefined} hint={seller ? "Nama taman dan bandar sahaja. Tak perlu alamat penuh." : undefined} autoComplete="off" maxLength={300} />
        {seller && <>
          <Choices name="role" question="Anda pemilik atau wakil?" choices={sellerRoles} error={errors.role} />
          <Choices name="plan" question="Bila anda bercadang nak jual?" choices={salePlans.map(p => p.label)} error={errors.plan} />
        </>}
        <div className="hidden" aria-hidden><input name="website" tabIndex={-1} autoComplete="off" defaultValue="" /></div>
        {seller && !decided && <div className="rounded-xl border border-white/15 p-3 text-xs leading-relaxed">
          <p>Benarkan Meta Pixel menggunakan kuki dan berkongsi aktiviti lawatan, penghantaran borang dan permintaan membuka WhatsApp dengan Meta untuk mengukur iklan? Anda boleh teruskan tanpa membenarkan.</p>
          <div className="mt-2 flex gap-3">
            <button type="button" disabled={pending} className="min-h-10 flex-1 rounded-lg border border-white/25" onClick={() => setDecided(true)}>Tidak, terima kasih</button>
            <button type="button" disabled={pending} className="min-h-10 flex-1 rounded-lg border border-white/25" onClick={() => {
              tracker.current ??= startOwnerPixel();
              setDecided(true);
            }}>Benarkan</button>
          </div>
        </div>}
        <SubmitButton pending={pending} className="h-13 w-full rounded-xl bg-gold text-base font-bold text-gold-foreground hover:bg-gold/90"><MessageCircle />{seller ? (phone ? "Simpan & buka WhatsApp" : "Minta dihubungi") : "Terus ke WhatsApp"}</SubmitButton>
        <p className="flex gap-2 text-xs text-muted-foreground"><Lock className="mt-px size-3.5 shrink-0" aria-hidden /><span>{seller ? `Dengan menghantar borang, anda membenarkan ${owner} menyimpan nama, nombor telefon, lokasi rumah, pilihan jualan dan sumber pautan untuk menghubungi anda tentang jualan ini.` : `Nama dan nombor anda disimpan oleh ${owner} untuk hubungi anda tentang hartanah sahaja.`}</span></p>
      </form>
    </FormErrors>
  );
}
