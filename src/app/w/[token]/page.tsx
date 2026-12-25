import type { Metadata } from "next";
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
  return { title: { absolute: title }, description: "Tinggalkan nama dan nombor, dan terus WhatsApp.", robots: { index: false, follow: false }, openGraph: { title, description: "Tinggalkan nama dan nombor, dan terus WhatsApp." } };
}

export default async function AdPage({ params }: Props) {
  const { token, owner } = await ownerOf(params);
  return (
    <div lang="ms" className="min-h-dvh bg-background">
      <header className="bg-sidebar px-5 pt-10 pb-20 text-center text-white">
        {owner ? <><h1 className="text-2xl font-extrabold">Hubungi {owner.name}</h1><p className="mt-1.5 text-sm text-white/75">{["Perunding hartanah", owner.ren && (/^ren/i.test(owner.ren) ? owner.ren : `REN ${owner.ren}`), owner.agency].filter(Boolean).join(" · ")}</p></>
          : <h1 className="text-2xl font-extrabold">Halaman ini sudah ditutup</h1>}
      </header>
      {owner && <main className="mx-auto -mt-12 max-w-md px-5 pb-10"><AdForm token={token} owner={owner.name} phone={owner.phone} /></main>}
    </div>
  );
}
