import type { Metadata } from "next";
import { Award, BadgeCheck, Building2, MapPin, ShieldCheck } from "lucide-react";
import { PixelCity } from "@/components/assistant/pixel-city";
import { creativeLabel } from "@/lib/assistant/seller-intent";
import { AdForm } from "@/components/assistant/ad-form";
import { createClient } from "@/lib/supabase/server";

type Props = { params: Promise<{ token: string }> };
type Owner = { name: string; ren: string | null; agency: string | null; phone: string | null };

async function ownerOf(params: Props["params"]) {
  const { token } = await params;
  const { data, error } = /^[A-Za-z0-9_-]{24,64}$/.test(token) ? await (await createClient()).rpc("ad_page", { p_token: token }) : { data: null, error: null };
  if (error) throw new Error(error.message);
  return { token, owner: data as Owner | null };
}
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { owner } = await ownerOf(params), title = owner ? `Hubungi ${owner.name}` : "Halaman ditutup";
  return { title: { absolute: title }, description: "Perunding hartanah berdaftar. Tinggalkan nama dan nombor, dan terus WhatsApp.", robots: { index: false, follow: false }, openGraph: { title, images: owner ? ["/ikhwan-arif.jpg"] : [], description: "Perunding hartanah berdaftar. Tinggalkan nama dan nombor, dan terus WhatsApp." } };
}

// What the owner states about himself. Nothing here is counted by the app, so change it here when it changes.
const YEARS = "8+", AREAS = "Kuala Lumpur, Selangor dan Negeri Sembilan";
// From his business card.
const AGENCY = { name: "Esprit Estate Agent Sdn Bhd", company: "1036697-P", licence: "E(1) 1448/8", address: "A-2-8, Jalan Vita 1, Plaza Crystalville, Lingkaran Cyberpoint Timur, Cyber 12, 63000 Cyberjaya", phone: "03-8320 4013" };
const STEPS = [["Isi nama dan nombor", "Tak sampai seminit."], ["WhatsApp terbuka", "Terus bercakap dengan saya, bukan orang lain."], ["Kita bincang", "Cerita apa yang anda cari atau nak jual."]];

export default async function AdPage({ params, searchParams }: Props & { searchParams: Promise<{ owner?: string | string[]; creative?: string | string[] }> }) {
  const { token, owner } = await ownerOf(params);
  if (!owner) return <main lang="ms" className="dark grid min-h-dvh place-items-center bg-background p-6 text-foreground"><h1 className="text-center text-xl font-bold">Halaman ini sudah ditutup</h1></main>;
  const ren = owner.ren?.replace(/^\s*REN\s*/i, "");
  const query = await searchParams;
  const seller = query.owner === "kl" && ren?.replace(/\D/g, "") === "35921";
  const proof: [React.ComponentType<{ className?: string }>, string, string][] = [
    [Award, seller ? "9 tahun pengalaman" : `Lebih ${parseInt(YEARS)} tahun pengalaman`, "Dalam jual, beli dan sewa hartanah."],
    ...(ren ? [[ShieldCheck, `Perunding hartanah berdaftar, REN ${ren}`, "Nombor ini boleh disemak dengan LPPEH, badan yang mengawal ejen hartanah di Malaysia."] as [typeof Award, string, string]] : []),
    [Building2, AGENCY.name, `Ejen hartanah berdaftar ${AGENCY.licence}.`],
    [MapPin, "Kawasan saya", seller ? "Kuala Lumpur hingga Kepong dan kawasan berhampiran di Selangor." : `${AREAS}.`],
  ];
  return (
    <div lang="ms" className="dark relative isolate min-h-dvh overflow-hidden bg-[#070d1c] text-foreground">
      <div aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(rgb(143_178_255/0.07)_1px,transparent_1px),linear-gradient(90deg,rgb(143_178_255/0.07)_1px,transparent_1px)] mask-[radial-gradient(ellipse_at_top,black_20%,transparent_70%)] bg-size-[44px_44px]" />
      <PixelCity className="absolute inset-x-0 top-0 -z-10 h-[220px] w-full mask-[linear-gradient(black_88%,transparent)] lg:h-[330px]" />
      <main className={`mx-auto grid max-w-5xl gap-x-14 gap-y-7 px-5 pb-12 lg:grid-cols-2 ${seller ? "pt-16 lg:pt-32" : "pt-[136px] lg:pt-[230px]"}`}>
        {seller ? <header className="self-start rounded-3xl border border-white/15 bg-[#101e39]/85 p-4 shadow-xl backdrop-blur-lg lg:p-7">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/ikhwan-arif.jpg" width={96} height={96} alt="" className="size-16 shrink-0 rounded-full border-2 border-gold object-cover lg:size-24" />
            <div><h1 className="text-lg font-bold leading-tight text-balance lg:text-2xl">{owner.name}</h1>
              <p className="mt-1 text-xs font-semibold text-gold">REN {ren} · 9 tahun pengalaman</p>
              <p className="mt-1 text-xs text-white/85">{AGENCY.name}</p>
            </div>
          </div>
          <p className="mt-3 text-sm leading-relaxed">Fokus rumah teres, semi-D dan banglo sekitar Bandar Sri Permaisuri, KL hingga Kepong dan kawasan berdekatan di Selangor.</p>
        </header> : <header className="text-center lg:text-left">
          <div className="mx-auto w-fit rounded-full bg-linear-to-br from-gold via-brand to-transparent p-[2px] shadow-[0_0_40px_rgb(143_178_255/0.35)] lg:mx-0">{/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/ikhwan-arif.jpg" alt={owner.name} width={480} height={480} fetchPriority="high" className="size-32 rounded-full border-4 border-[#0c1730] bg-[#0c1730] object-cover lg:size-40" /></div>
          {ren && <p className="mx-auto mt-4 flex w-fit items-center gap-1.5 rounded-full border border-ok/30 bg-ok/10 px-3 py-1 text-[13px] font-semibold text-ok lg:mx-0"><BadgeCheck className="size-4" />REN berdaftar {ren}</p>}
          <h1 className="mt-3 text-[1.7rem] leading-tight font-extrabold tracking-tight text-balance lg:text-4xl">{owner.name}</h1>
          <p className="mt-1.5 text-sm text-muted-foreground lg:text-base">Senior Negotiator · {AGENCY.name}</p>
          <p className="mt-4 text-[15px] leading-relaxed lg:text-lg"><b className="text-gold">{YEARS} tahun</b> bantu orang jual, beli dan sewa hartanah di {AREAS}.</p>
        </header>}
        <div className="lg:row-span-2"><AdForm creative={seller ? creativeLabel(query.creative) : ""} seller={seller} token={token} owner={owner.name} phone={owner.phone} /></div>
        <section aria-label="Tentang saya" className="grid content-start gap-2.5">
          {proof.map(([Icon, title, text]) => (
            <div key={title} className="flex gap-3.5 rounded-2xl border border-white/10 bg-white/4 p-4"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand/15 text-brand"><Icon className="size-5" /></span>
              <span className="min-w-0"><b className="block text-[15px] break-words">{title}</b><span className="text-[13px] text-muted-foreground">{text}</span></span></div>
          ))}
        </section>
        <section className="lg:col-span-2 lg:mt-6">
          <h2 className="text-lg font-bold">Apa jadi lepas ini?</h2>
          <ol className="mt-3 grid gap-4 sm:grid-cols-3">{(seller ? [["Isi maklumat", "Isi butiran rumah, peranan dan tempoh jualan."], ["Buka WhatsApp", "Tekan Hantar jika ingin memulakan perbualan."], ["Bincang harga", "Kita semak harga dan rancangan jualan anda."]] : STEPS).map(([title, text], i) => (
            <li key={title} className="flex gap-3"><span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full border border-gold/50 text-sm font-bold text-gold">{i + 1}</span><span><b className="block text-[15px]">{title}</b><span className="text-[13px] text-muted-foreground">{text}</span></span></li>))}</ol>
        </section>
        <footer className="border-t border-white/10 pt-6 text-xs leading-relaxed text-muted-foreground lg:col-span-2">
          <p className="font-semibold text-foreground">{AGENCY.name} ({AGENCY.company})</p>
          <p>Ejen Hartanah {AGENCY.licence}</p><p>{AGENCY.address}</p>
          <p>Tel pejabat: <a className="underline underline-offset-2" href={`tel:+6${AGENCY.phone.replace(/\D/g, "")}`}>{AGENCY.phone}</a></p>
        </footer>
      </main>
    </div>
  );
}
