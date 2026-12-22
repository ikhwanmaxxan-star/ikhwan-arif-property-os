"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bookmark, History, Loader2, Search, X } from "lucide-react";
import { toast } from "sonner";
import { useFormAction } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { deleteSearch, rememberSearch, saveSearch } from "@/lib/actions/master";
import type { SavedSearch } from "@/lib/types";

/** The main way in: ordinary words, in English or Malay, in one box. */
export function MasterSearchBar({ q = "", autoFocus }: { q?: string; autoFocus?: boolean }) {
  const router = useRouter();
  const [value, setValue] = useState(q);
  const [seen, setSeen] = useState(q);
  const [pending, start] = useTransition();
  if (q !== seen) { setSeen(q); setValue(q); }
  const go = (text: string) => {
    const t = text.trim();
    if (t) void rememberSearch(t).catch(() => {});
    start(() => router.push(t ? `/master?${new URLSearchParams({ q: t })}` : "/master"));
  };
  return (
    <form role="search" className="flex gap-2" onSubmit={(e) => { e.preventDefault(); go(value); }}>
      <div className="relative min-w-0 flex-1">
        <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-brand" />
        <input value={value} onChange={(e) => setValue(e.target.value)} autoFocus={autoFocus} aria-label="Search the Master List" enterKeyHint="search" autoComplete="off" maxLength={200}
          placeholder="Cheras condo 3 bilik bawah 500k"
          className="h-13 w-full rounded-xl border border-input bg-card pr-11 pl-12 text-base shadow-xs outline-none placeholder:text-muted-foreground/70 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25" />
        {value && <button type="button" aria-label="Clear search" onClick={() => { setValue(""); if (q) go(""); }} className="absolute top-1/2 right-3 -translate-y-1/2 rounded p-1.5 text-muted-foreground hover:bg-accent"><X className="size-4" /></button>}
      </div>
      <Button type="submit" className="h-13 rounded-xl bg-brand px-5 text-base hover:bg-brand/90 max-sm:px-4" disabled={pending} aria-label="Search">
        {pending ? <Loader2 className="animate-spin" /> : <Search className="sm:hidden" />}<span className="max-sm:hidden">Search</span>
      </Button>
    </form>
  );
}

const chip = "inline-flex h-8 items-center gap-1.5 rounded-full border bg-card px-3 text-[13px] hover:bg-accent";
const wordsOf = (query: string) => new URLSearchParams(query).get("q") ?? query;

export function SearchShortcuts({ saved, recent, examples }: { saved: SavedSearch[]; recent: SavedSearch[]; examples?: boolean }) {
  const { pending, run } = useFormAction();
  const samples = ["Cheras bawah 500k", "KL condo above 1000 sqft", "Kajang rumah teres bawah 450k", "Property boleh COA"];
  const show = recent.length ? [] : examples ? samples : [];
  if (!saved.length && !recent.length && !show.length) return null;
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      {saved.map((s) => (
        <span key={s.id} className={`${chip} border-brand/40 pr-1.5`}>
          <Link href={`/master?${s.query}`} className="inline-flex items-center gap-1.5"><Bookmark className="size-3.5 text-brand" />{s.name}</Link>
          <button type="button" disabled={pending} aria-label={`Delete saved search ${s.name}`} className="rounded-full p-2 text-muted-foreground hover:bg-secondary hover:text-foreground"
            onClick={() => run(() => deleteSearch(s.id), () => { toast.success("Saved search deleted"); })}><X className="size-3" /></button>
        </span>
      ))}
      {recent.map((s) => <Link key={s.id} href={`/master?${s.query}`} className={chip}><History className="size-3.5 text-muted-foreground" />{wordsOf(s.query)}</Link>)}
      {show.length > 0 && <span className="text-[13px] text-muted-foreground">Try:</span>}
      {show.map((s) => <Link key={s} href={`/master?${new URLSearchParams({ q: s })}`} className={chip}>{s}</Link>)}
    </div>
  );
}

export function SaveSearchButton({ query, suggested }: { query: string; suggested: string }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(suggested);
  const { pending, run } = useFormAction();
  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) setName(suggested); }}>
      <DialogTrigger asChild><Button variant="outline" className="bg-card"><Bookmark />Save search</Button></DialogTrigger>
      <DialogContent>
        <form onSubmit={(e) => { e.preventDefault(); run(() => saveSearch(name, query), () => { setOpen(false); toast.success("Search saved"); }); }}>
          <DialogHeader>
            <DialogTitle>Save this search</DialogTitle>
            <DialogDescription>Open it again in one tap. Results are always up to date.</DialogDescription>
          </DialogHeader>
          <Input className="my-4" aria-label="Search name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="Mr Tan, Cheras condo" />
          <DialogFooter><Button type="submit" disabled={pending}>Save</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
