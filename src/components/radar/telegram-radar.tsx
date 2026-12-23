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
import { type Cursor, forAccount, readKeys, search, whoAmI } from "@/lib/telegram-client";
import { type Hit, type LiveMessage, type Plan, readHits } from "@/lib/telegram-live";
import { type Band, comparable, type Estimate, type Found, planRadar, sortFound } from "@/lib/telegram-radar";

type Lane = { q: string; where: "channels" | "groups"; next: Cursor };
type Shown = ReturnType<typeof sortFound> & { read: number; ads: number; more: boolean };
const say = (e: unknown) => (e instanceof Error && e.message ? e.message : "The search stopped. Try again.");
const DAYS = 60;

/** Searches the person's own channels and groups when they press the button, and keeps the ads priced below completed sales. */
export function TelegramRadar({ scope, band }: { scope: string; band: Band }) {
  const [state, setState] = useState<"checking" | "off" | "ready">("checking");
  const [text, setText] = useState(""), [step, setStep] = useState(""), [error, setError] = useState(""), [shown, setShown] = useState<Shown | null>(null);
  const kept = useRef<{ messages: LiveMessage[]; lanes: Lane[]; plan: Plan; since: number; sales: Map<string, Estimate> } | null>(null);

  useEffect(() => {
    let live = true;
    void (async () => {
      await forAccount(scope);
      if (live) setState(readKeys() ? "ready" : "off");
    })();
    return () => { live = false; };
  }, [scope]);

  const load = async () => {
    const k = kept.current!;
    setError(""); setStep("Connecting to Telegram");
    try {
      if (!(await whoAmI())) { setState("off"); return; }
      const lanes: Lane[] = [];
      // One request at a time, so Telegram is never flooded
      for (const [i, lane] of k.lanes.entries()) {
        setStep(`Searching your channels and groups: ${i + 1} of ${k.lanes.length}`);
        try { const page = await search(lane.q, lane.where, k.since, lane.next); k.messages.push(...page.messages); if (page.next) lanes.push({ ...lane, next: page.next }); }
        catch (e) { k.lanes = [...lanes, ...k.lanes.slice(i)]; throw e; }
      }
      k.lanes = lanes;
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
      setShown({ ...sortFound(hits, k.sales, band), read: k.messages.length, ads: hits.length, more: k.lanes.length > 0 });
    } catch (e) { setError(say(e)); } finally { setStep(""); }
  };
  const start = () => {
    try {
      const plan = planRadar(text, band);
      kept.current = { messages: [], plan, sales: new Map(), since: Math.floor(Date.now() / 1000) - DAYS * 86400, lanes: plan.queries.flatMap((q) => (["channels", "groups"] as const).map((where) => ({ q, where, next: null }))) };
      setShown(null); void load();
    } catch (e) { setError(say(e)); }
  };
  const market = (h: Hit) => {
    const { sale } = h as Found;
    return <div className="mt-3 rounded-lg bg-brand-soft px-3 py-2.5 text-sm"><p><b className="text-ok">{gapText(sale.discount)}</b> market, about {formatRM(sale.value)}</p><p className="mt-0.5 text-[13px] text-muted-foreground">From {sale.n} NAPIC sales in the same {sale.scope === "Project" ? "project" : "area"}</p><div className="mt-2"><StatusBadge value={`${sale.confidence} confidence`} /></div></div>;
  };

  return (
    <section className="mb-8 rounded-xl border bg-card p-5" aria-label="Radar in Telegram">
      <h2 className="font-semibold">Find in all my Telegram channels and groups</h2>
      <p className="mt-1 text-sm text-muted-foreground">Compares ads from the last {DAYS} days with completed sales. The ads are not saved.</p>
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
          <p className="text-sm font-semibold">{shown.fit.length ? `${shown.fit.length} ${shown.fit.length === 1 ? "ad is" : "ads are"} ${band.min}%${band.most < 100 ? ` to ${band.most}%` : " or more"} below market` : "No ad is in your range yet"}</p>
          <p className="mt-0.5 text-[13px] text-muted-foreground">{shown.read.toLocaleString()} messages read, {shown.ads.toLocaleString()} sale ads found, {shown.compared.toLocaleString()} could be compared.</p>
        </div>
        <Cards hits={shown.fit} extra={market} />
        {shown.check.length > 0 && <><div><h3 className="font-semibold">Check first</h3><p className="mt-0.5 text-[13px] text-muted-foreground">Too cheap to be sure, or the sales are too different. Ask the agent before you advertise.</p></div><Cards hits={shown.check} extra={market} /></>}
        {shown.more && <Button variant="outline" className="bg-card" disabled={Boolean(step)} onClick={() => void load()}>{step && <Loader2 className="animate-spin" />}Search older posts</Button>}
      </div>}
    </section>
  );
}
