"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { rememberSearch } from "@/lib/actions/master";

/** A buyer's message can hold a phone number, so it is handed over in memory and never put in the address. */
export const HANDOVER = "hartaos-wtb";

export function RequirementBox({ value, onChange, onFind, pending, rows = 3, children }: { value: string; onChange: (v: string) => void; onFind: () => void; pending: boolean; rows?: number; children?: React.ReactNode }) {
  return (
    <form className="rounded-2xl border glass-bar p-2 shadow-lg shadow-black/5 transition focus-within:border-ring focus-within:ring-4 focus-within:ring-ring/15" onSubmit={(e) => { e.preventDefault(); onFind(); }}>
      <textarea value={value} onChange={(e) => onChange(e.target.value)} rows={rows} maxLength={4000} aria-label="Buyer requirements" placeholder="Paste your buyer requirements or search for a property..."
        onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); onFind(); } }}
        className="block w-full resize-y bg-transparent px-3 pt-2.5 pb-1 text-base leading-relaxed outline-none placeholder:text-muted-foreground" />
      <div className="flex flex-wrap items-center justify-end gap-2 p-1">
        {children}
        <Button type="submit" className="h-11 rounded-xl bg-brand px-5 text-base font-semibold hover:bg-brand/90 max-sm:px-3!" disabled={pending || !value.trim()}>{pending ? <Loader2 className="animate-spin" /> : null}Find Matches<ArrowRight /></Button>
      </div>
    </form>
  );
}

const TRY = ["Double storey Shah Alam bawah 650k freehold", "Condo Subang Jaya 3 bilik dekat LRT", "Nak sewa condo Wangsa Maju max RM1800"];
export function DashboardHero() {
  const router = useRouter();
  const [text, setText] = useState("");
  const [pending, start] = useTransition();
  const match = (t = text) => { if (!t.trim()) return; sessionStorage.setItem(HANDOVER, t); start(() => router.push("/matching")); };
  const search = () => { const q = text.trim().replace(/\s+/g, " ").slice(0, 200); void rememberSearch(q).catch(() => {}); start(() => router.push(`/master?${new URLSearchParams({ q })}`)); };
  return (
    <section aria-label="Find a property" className="mb-6">
      <RequirementBox value={text} onChange={setText} onFind={() => match()} pending={pending}>
        <Button type="button" variant="ghost" className="h-11 rounded-xl max-sm:px-1.5!" disabled={pending || !text.trim()} onClick={search}><Search />Search listings only</Button>
      </RequirementBox>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-[13px]"><span className="text-muted-foreground">Try:</span>
        {TRY.map((t) => <button key={t} type="button" onClick={() => match(t)} className="rounded-full border bg-card px-3 py-1.5 transition-colors hover:border-brand/50 hover:bg-accent">{t}</button>)}
      </div>
    </section>
  );
}
