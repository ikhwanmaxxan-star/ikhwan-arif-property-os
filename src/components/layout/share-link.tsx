"use client";

import { Share2 } from "lucide-react";
import { copyText } from "@/components/properties/controls";
import { Button } from "@/components/ui/button";

/** The agents' link: the phone's own share sheet, or copied where there is none. Nothing is sent by the app itself. */
export function ShareLink({ url }: { url: string }) {
  const share = async () => {
    if (!navigator.share) return void copyText(url, "Link copied");
    try { await navigator.share({ text: `Hi, ni semua listing saya. Boleh check mana yang available, harga dan jenis: ${url}` }); }
    catch (e) { if ((e as Error).name !== "AbortError") copyText(url, "Link copied"); }
  };
  return (
    <section aria-label="Link for agents" className="mb-8 flex items-center gap-3 rounded-2xl bg-brand-soft p-4 text-accent-foreground">
      <p className="min-w-0 flex-1"><b className="block">Link for agents</b><span className="text-[13px]">Your listings, for agents to open without an account</span></p>
      <Button type="button" className="h-11 rounded-xl px-4" onClick={share}><Share2 />Share</Button>
    </section>
  );
}
