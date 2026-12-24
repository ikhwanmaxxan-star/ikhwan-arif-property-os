"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Loader2, Radar, Send } from "lucide-react";
import { Cards } from "@/components/master/live-search";
import { StatusBadge } from "@/components/shared/display";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { estimateAds } from "@/lib/actions/radar";
import { formatRM } from "@/lib/format";
import { gapText } from "@/lib/radar";
import { cn } from "@/lib/utils";
import { type Cursor, forAccount, readKeys, search, whoAmI } from "@/lib/telegram-client";
import { type Hit, type LiveMessage, type Plan, readHits } from "@/lib/telegram-live";
import { type Band, comparable, type Estimate, type Found, gradeFound, othersAsk, planRadar } from "@/lib/telegram-radar";

type Lane = { q: string; where: "channels" | "groups"; next: Cursor };
type Shown = ReturnType<typeof gradeFound> & { others: ReturnType<typeof othersAsk>; read: number; ads: number; more: boolean };
const say = (e: unknown) => (e instanceof Error && e.message ? e.message : "The search stopped. Try again.");
const DAYS = 60;
/** Pages of 100 messages read for each search word on one press. */
const ROUNDS = 3;

type Kind = Hit["kind"];
const SHOW: [Kind | "All", string][] = [["All", "All"], ["Subsale", "Subsale"], ["Auction", "Auction (lelong)"], ["New Project", "New project"]];
const CHOICE = "hartaos-radar-kind";

/** Searches the person's own channels and groups when they press the button, and keeps the ads priced below completed sales. */
export function TelegramRadar({ scope, band }: { scope: string; band: Band }) {
  const [state, setState] = useState<"checking" | "off" | "ready">("checking");
  const [text, setText] = useState(""), [step, setStep] = useState(""), [error, setError] = useState(""), [shown, setShown] = useState<Shown | null>(null), [only, setOnly] = useState<number | null>(null), [kind, setKind] = useState<Kind | "All">("All");
  const kept = useRef<{ messages: LiveMessage[]; lanes: Lane[]; plan: Plan; since: number; sales: Map<string, Estimate> } | null>(null);

  useEffect(() => {
    let live = true;
    void (async () => {
      await forAccount(scope);
      if (!live) return;
      setState(readKeys() ? "ready" : "off");
      const last = SHOW.find(([k]) => k === localStorage.getItem(CHOICE));
      if (last) setKind(last[0]);
    })();
    return () => { live = false; };
  }, [scope]);

  const load = async () => {
    const k = kept.current!;
    setError(""); setStep("Connecting to Telegram");
    try {
      if (!(await whoAmI())) { setState("off"); return; }
      for (let round = 1; round <= ROUNDS && k.lanes.length; round++) {
        const lanes: Lane[] = [];
        // One request at a time, so Telegram is never flooded
        for (const [i, lane] of k.lanes.entries()) {
          setStep(`Reading your channels and groups, part ${round} of ${ROUNDS}: ${k.messages.length.toLocaleString()} messages so far`);
          try { const page = await search(lane.q, lane.where, k.since, lane.next); k.messages.push(...page.messages); if (page.next) lanes.push({ ...lane, next: page.next }); }
          catch (e) { k.lanes = [...lanes, ...k.lanes.slice(i)]; throw e; }
        }
        k.lanes = lanes;
      }
    } catch (e) { setError(say(e)); }
    // What was found before a stop is still compared
    try {
      const hits: Hit[] = comparable(readHits(k.messages, k.plan)), fresh = hits.filter((h) => !k.sales.has(h.key));
      for (let i = 0; i < fresh.length; i += 25) {
        setStep(`Comparing prices: ${i} of ${fresh.length}`);
        const part = fresh.slice(i, i + 25), r = await estimateAds(part.map((h) => h.ask));
        if (!r.ok) throw new Error(r.error);
        part.forEach((h, n) => k.sales.set(h.key, r.data[n]));
      }
      setShown({ ...gradeFound(hits, k.sales, band), others: othersAsk(hits), read: new Set(k.messages.map((m) => `${m.chat.id}/${m.id}`)).size, ads: hits.length, more: k.lanes.length > 0 });
    } catch (e) { setError(say(e)); } finally { setStep(""); }
  };
  const start = () => {
    try {
      const plan = planRadar(text, band);
      kept.current = { messages: [], plan, sales: new Map(), since: Math.floor(Date.now() / 1000) - DAYS * 86400, lanes: plan.queries.flatMap((q) => (["channels", "groups"] as const).map((where) => ({ q, where, next: null }))) };
      setShown(null); setOnly(null); void load();
    } catch (e) { setError(say(e)); }
  };
  const market = (h: Hit) => {
    const { sale } = h as Found, other = shown?.others.get(h.key);
    return <div className="mt-3 rounded-lg bg-brand-soft px-3 py-2.5 text-sm"><p><b className="text-ok">{gapText(Math.floor(sale.discount!))}</b> market, about {formatRM(sale.value)}</p><p className="mt-0.5 text-[13px] text-muted-foreground">From {sale.n} NAPIC sales in the same {sale.scope === "Project" ? "project" : "area"}</p>{other && <p className="mt-0.5 text-[13px] text-muted-foreground">{other.n} similar ads in your Telegram ask about {formatRM(other.value)}</p>}<div className="mt-2"><StatusBadge value={`${sale.confidence} confidence`} /></div></div>;
  };

  const pick = (k: Kind | "All") => { setKind(k); setOnly(null); try { localStorage.setItem(CHOICE, k); } catch {} };
  const every = shown?.grades.flatMap((g) => g.hits) ?? [], count = (k: Kind | "All") => (k === "All" ? every.length : every.filter((h) => h.kind === k).length);
  const grades = shown?.grades.map((g) => ({ ...g, hits: kind === "All" ? g.hits : g.hits.filter((h) => h.kind === kind) })) ?? [], total = count(kind);
  const seen = grades.filter((g) => g.hits.length && (only === null || g.from === only));
  return (
    <section className="mb-8 rounded-xl border bg-card p-5" aria-label="Radar in Telegram">
      <h2 className="font-semibold">Find in all my Telegram channels and groups</h2>
      <p className="mt-1 text-sm text-muted-foreground">Lists sale ads from the last {DAYS} days that are {band.min}% to {band.most}% below completed sales. Only the links are shown. The ads are not saved.</p>
      {state === "off" ? <Button asChild className="mt-4"><Link href="/telegram"><Send />Connect Telegram</Link></Button> : (
        <form role="search" className="mt-4 flex gap-2 max-sm:flex-col" onSubmit={(e) => { e.preventDefault(); if (!step) start(); }}>
          <Input value={text} onChange={(e) => setText(e.target.value)} maxLength={200} aria-label="Place, or leave empty for everywhere" placeholder="Shah Alam, or leave empty for everywhere" className="h-11 bg-background" />
          <Button type="submit" disabled={Boolean(step) || state !== "ready"} className="h-11 bg-brand px-5 hover:bg-brand/90">{step ? <Loader2 className="animate-spin" /> : <Radar />}Find below market</Button>
        </form>
      )}
      {step && <p role="status" className="mt-4 text-sm text-muted-foreground">{step}</p>}
      {error && <p role="alert" className="mt-4 rounded-lg bg-warn-soft px-4 py-3 text-sm text-warn">{error}</p>}
      {shown && <div className="mt-5 space-y-4">
        <div>
          <p className="text-sm font-semibold">{shown.total ? `${shown.total.toLocaleString()} ${shown.total === 1 ? "ad" : "ads"} below market` : "No ad below market yet. Try another place, or search older posts."}</p>
          <p className="mt-0.5 text-[13px] text-muted-foreground">{shown.read.toLocaleString()} messages read, {shown.ads.toLocaleString()} sale ads found, {shown.compared.toLocaleString()} could be compared{shown.beyond > 0 && `. ${shown.beyond.toLocaleString()} more than ${band.most}% below left out, most likely a mistake in the price`}.</p>
          {shown.ads > shown.compared && <p className="mt-0.5 text-[13px] text-muted-foreground">Not compared: {[[shown.not.size, "without a size"], [shown.not.type, "without a property type"], [shown.not.sales, "with too few sold homes like it"]].filter(([n]) => n).map(([n, why]) => `${n.toLocaleString()} ${why}`).join(", ")}.</p>}
        </div>
        {shown.total > 0 && <div role="group" aria-label="Type of sale" className="flex flex-wrap gap-1 rounded-xl bg-muted p-1 sm:w-fit">{SHOW.filter(([k]) => k !== "New Project" || count(k) > 0 || kind === k).map(([k, label]) => (
          <button key={k} type="button" aria-pressed={kind === k} onClick={() => pick(k)} className={cn("flex-1 rounded-lg px-3.5 py-2 text-sm font-medium whitespace-nowrap text-muted-foreground hover:text-foreground", kind === k && "bg-primary text-primary-foreground hover:text-primary-foreground")}>{label} <span className="tabular-nums opacity-70">{count(k)}</span></button>
        ))}</div>}
        {shown.total > 0 && total === 0 && <p className="text-sm text-muted-foreground">None of this type. Choose another type, or search older posts.</p>}
        {total > 0 && <div role="group" aria-label="Grade" className="flex flex-wrap gap-2">{[{ from: null, label: "All", n: total }, ...grades.map((g) => ({ from: g.from, label: g.label, n: g.hits.length }))].map((g) => (
          <button key={g.label} type="button" aria-pressed={only === g.from} disabled={!g.n} onClick={() => setOnly(g.from)} className={cn("rounded-full border bg-card px-3.5 py-2 text-sm font-medium whitespace-nowrap hover:bg-accent disabled:opacity-50", only === g.from && "border-brand bg-brand-soft text-brand")}>{g.label} <span className="tabular-nums opacity-70">{g.n}</span></button>
        ))}</div>}
        {seen.map((g) => <section key={g.from} aria-label={`${g.label} below market`} className="space-y-3">
          <div><h3 className="font-semibold">{g.label} below market</h3>{g.from >= 40 && <p className="mt-0.5 text-[13px] text-muted-foreground">Ask the agent why it is this cheap. It may be an auction, a share of the title or a wrong price.</p>}</div>
          <Cards hits={g.hits} extra={market} />
        </section>)}
        {shown.more && <Button variant="outline" className="bg-card" disabled={Boolean(step)} onClick={() => void load()}>{step && <Loader2 className="animate-spin" />}Search older posts</Button>}
      </div>}
    </section>
  );
}
