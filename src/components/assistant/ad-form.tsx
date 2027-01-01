"use client";

import { useRef, useState } from "react";
import { CheckCircle2, Lock, MessageCircle } from "lucide-react";
import { FormErrors, readForm, SubmitButton, TextField, useFormAction } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import { sendAdLead } from "@/lib/actions/ad-page";
import { startOwnerPixel } from "./owner-pixel";
import { whatsappUrl } from "@/lib/format";
import { qualify, type SellerSource } from "@/lib/assistant/btp-seller";

/** What someone sees after tapping the ad. The lead is saved first, then WhatsApp opens. */
export function AdForm({ token, owner, phone, seller = false, source = null }: { seller?: boolean; token: string; owner: string; phone: string | null; source?: SellerSource | null }) {
  const { pending, errors, run } = useFormAction();
  const [chat, setChat] = useState<string | null>(null);
  const tracker = useRef<ReturnType<typeof startOwnerPixel> | null>(null);
  const [decided, setDecided] = useState(false);
  const [role, setRole] = useState("");
  const [state, setState] = useState("");
  const [timing, setTiming] = useState("");
  const [pin, setPin] = useState("");
  const answers = { role, state, timing, pin };
  const checked = source ? qualify(answers) : null;
  const selectClass = "mt-1 min-h-12 w-full rounded-xl border border-white/25 bg-[#101b36] px-3 text-base";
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
        if (pending || busy.current || typeof checked === "string") return;
        const v = readForm(e.currentTarget), about = String(v.about ?? "").trim();
        busy.current = true;
        run(async () => {
          try {
            return await sendAdLead(token, v, seller, source ? { ...source, ...answers } : null);
          } finally {
            busy.current = false;
          }
        }, () => {
          const measure = seller && !v.website ? tracker.current : null;
          measure?.("Lead");
          const tag = source ? ` [${source.code}]` : "";
          const url = phone ? whatsappUrl(phone, `Salam ${owner}, saya ${String(v.name).trim()} dari iklan Facebook${tag}.${seller ? ` Saya nak jual rumah di ${about}.` : about ? ` ${about}` : ""}`) : "";
          setChat(url);
          if (url) {
            // A handoff request, not a confirmed sent WhatsApp message.
            measure?.("Contact");
            if (measure) window.setTimeout(() => window.location.assign(url), 250);
            else window.location.assign(url);
          }
        });
      }}>
        {source ? <fieldset disabled={pending} className="space-y-4">
          <legend className="text-xl font-bold">Bincang jualan rumah anda</legend>
          <label className="block text-sm">Anda menjual sebagai siapa?
            <select className={selectClass} value={role} onChange={e => setRole(e.target.value)}>
              <option value="">Pilih peranan</option><option value="owner">Pemilik</option><option value="joint">Pemilik bersama</option>
              <option value="agent">Ejen hartanah</option><option value="other">Wakil lain</option>
            </select>
          </label>
          {(role === "owner" || role === "joint") && <label className="block text-sm">Di mana rumah yang hendak dijual?
            <select className={selectClass} value={state} onChange={e => setState(e.target.value)}>
              <option value="">Pilih negeri</option><option value="kl">W.P. Kuala Lumpur</option>
              <option value="sg">Selangor</option><option value="other">Negeri lain</option>
            </select>
          </label>}
          {(role === "owner" || role === "joint") && (state === "kl" || state === "sg") && <>
            <label className="block text-sm">Bila anda nak mula menjual?
              <select className={selectClass} value={timing} onChange={e => setTiming(e.target.value)}>
                <option value="">Pilih tempoh</option><option value="soon">Dalam 30 hari</option><option value="later">31 hingga 90 hari</option>
                <option value="future">Selepas 90 hari</option><option value="price">Semak harga sahaja</option>
              </select>
            </label>
            {(timing === "soon" || timing === "later") && <label className="block text-sm">Koordinat pintu masuk taman atau projek
              <input className={selectClass} autoComplete="off" value={pin} maxLength={110} onChange={e => setPin(e.target.value)} placeholder="Latitud, longitud" />
              <span className="mt-2 block text-xs">Tekan lama pada peta Google Maps di pintu masuk, kemudian salin dua nombor koordinat. Tak perlu alamat atau nombor unit. Kami hanya simpan jarak anggaran.</span>
            </label>}
          </>}
          <p role="status" className="text-sm text-gold">{typeof checked === "string"
            ? (role && (role === "agent" || role === "other" || state === "other" || timing === "future" || timing === "price" || pin) ? checked : "")
            : "Lokasi dalam kawasan khidmat. Sila lengkapkan maklumat di bawah."}</p>
        </fieldset> : seller ? <div><h2 className="text-xl font-bold">Nak jual rumah di KL?</h2><p className="mt-1 text-sm text-muted-foreground">Isi maklumat untuk semakan harga jualan percuma.</p></div> : <div><h2 className="text-xl font-bold">Nak jual, beli atau sewa?</h2><p className="mt-1 text-sm text-muted-foreground">Isi nama dan nombor, kita terus sambung di WhatsApp.</p></div>}
        {typeof checked !== "string" && <>
        <TextField name="name" label="Nama" required autoComplete="name" maxLength={160} />
        <TextField name="phone" label="Nombor telefon" type="tel" required autoComplete="tel" maxLength={30} />
        <TextField name="about" required={seller} label={seller ? "Lokasi rumah yang nak dijual" : "Hartanah / kawasan (kalau ada)"} placeholder={seller ? "Contoh: Taman Maluri, Cheras" : undefined} hint={seller ? "Nama taman dan bandar sahaja. Tak perlu alamat penuh." : undefined} autoComplete="off" maxLength={source ? 120 : 300} />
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
        <p className="flex gap-2 text-xs text-muted-foreground"><Lock className="mt-px size-3.5 shrink-0" aria-hidden /><span>{seller ? `Dengan menghantar borang, anda membenarkan ${owner} menyimpan nama, nombor telefon dan lokasi rumah untuk menghubungi anda tentang jualan ini.` : `Nama dan nombor anda disimpan oleh ${owner} untuk hubungi anda tentang hartanah sahaja.`}</span></p>
        {source && <p className="text-xs text-muted-foreground">Kami turut merekodkan kod iklan, peranan, tempoh jualan, negeri dan anggaran jarak untuk menyemak permintaan ini.</p>}
        </>}
      </form>
    </FormErrors>
  );
}
