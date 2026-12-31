"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Copy, ExternalLink, Loader2, RefreshCw, Search, SearchX, Unplug } from "lucide-react";
import { toast } from "sonner";
import { DealCards } from "@/components/grades/deal-cards";
import { GradeFilters } from "@/components/grades/grade-filters";
import { GradedListings } from "@/components/grades/graded-listings";
import { PriceCheck } from "@/components/grades/price-check";
import { useGrading } from "@/components/grades/use-grading";
import { LiveFilters } from "@/components/master/live-filters";
import { copyText } from "@/components/properties/controls";
import { ConfirmDelete } from "@/components/shared/confirm-delete";
import { EmptyState, Panel } from "@/components/shared/display";
import { TextField } from "@/components/shared/form";
import { StatusBadge } from "@/components/shared/display";
import { Button } from "@/components/ui/button";
import { staleDeals } from "@/lib/actions/grades";
import { type Deal, gradable } from "@/lib/deal";
import { GRADE_ALL, pickGrades, type Rules, type Sort, sortGrades } from "@/lib/grading";
import { ALL, narrow } from "@/lib/live-filter";
import { askCode, changeKeys, type Cursor, disconnect, enterCode, enterPassword, forAccount, readKeys, search, whoAmI } from "@/lib/telegram-client";
import { type Hit, type LiveMessage, type LiveResults, planSearch, priceText, readHits } from "@/lib/telegram-live";

type Step = "checking" | "keys" | "phone" | "code" | "password" | "ready" | "failed";
type Lane = { q: string; where: "channels" | "groups"; next: Cursor };
const say = (e: unknown) => (e instanceof Error ? e.message : "Telegram did not accept this. Try again.");
const AGES = [["30", "Last 30 days"], ["90", "Last 3 months"], ["365", "Last 12 months"]] as const;

export function LiveSearch({ initial, scope, rules, kept, open }: { initial: string; scope: string; rules: Rules; kept: Deal[]; open?: string }) {
  const [step, setStep] = useState<Step>("checking");
  const [name, setName] = useState("");
  const [problem, setProblem] = useState("");
  const [round, setRound] = useState(0);

  useEffect(() => {
    let live = true;
    void (async () => {
      await forAccount(scope);
      if (!readKeys()) { if (live) setStep("keys"); return; }
      try { const who = await whoAmI(); if (live) { setName(who ?? ""); setStep(who ? "ready" : "phone"); } }
      catch (e) { if (live) { setProblem(say(e)); setStep("failed"); } }
    })();
    return () => { live = false; };
  }, [round, scope]);
  const recheck = () => { setStep("checking"); setRound((n) => n + 1); };

  if (step === "checking") return <Panel><p className="flex items-center gap-3 text-sm" role="status"><Loader2 className="size-4 animate-spin" />Connecting to Telegram</p></Panel>;
  // What was graded before can be read without Telegram, for example from an alert opened on another phone
  const before = <GradedListings deals={kept} rules={rules} open={open} />;
  if (step === "failed") return (
    <div className="space-y-6"><Panel title="Not connected">
      <p className="mb-4 text-sm" role="alert">{problem}</p>
      <div className="flex flex-wrap gap-2"><Button onClick={recheck}>Try again</Button><Button variant="outline" className="bg-card" onClick={() => setStep("keys")}>Change App ID</Button></div>
    </Panel>{before}</div>
  );
  if (step !== "ready") return <div className="space-y-6"><SignIn step={step} go={setStep} done={recheck} />{before}</div>;
  return <Finder {...{ initial, name, rules, kept, open }} signedOut={() => setStep("phone")} left={() => setStep("keys")} />;
}

function SignIn({ step, go, done }: { step: Step; go: (s: Step) => void; done: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState({ phone: "", hash: "" });
  const submit = (work: (v: (k: string) => string) => Promise<void>) => async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setBusy(true); setError("");
    try { await work((k) => String(data.get(k) ?? "").trim()); } catch (x) { setError(say(x)); } finally { setBusy(false); }
  };
  const foot = (label: string, back?: [string, Step]) => (
    <>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy}>{busy && <Loader2 className="animate-spin" />}{label}</Button>
        {back && <Button type="button" variant="ghost" disabled={busy} onClick={() => { setError(""); go(back[1]); }}>{back[0]}</Button>}
      </div>
    </>
  );
  return (
    <div className="max-w-2xl space-y-5">
      {step === "keys" && (
        <Panel title="Step 1 of 2: Get your Telegram app key">
          <ol className="mb-5 list-decimal space-y-2 pl-5 text-sm">
            <li>Open <a href="https://my.telegram.org/apps" target="_blank" rel="noreferrer" className="font-medium text-brand underline">my.telegram.org</a> and sign in with your phone number. The code arrives inside Telegram.</li>
            <li>Press <b>API development tools</b>. For the title write <b>Harta Search</b>, for the short name <b>hartasearch</b>, then press <b>Create application</b>.</li>
            <li>Copy <b>App api_id</b> and <b>App api_hash</b> into the boxes below.</li>
          </ol>
          <form key="keys" className="space-y-4" onSubmit={submit(async (v) => {
            const id = Number(v("api_id")), hash = v("api_hash").toLowerCase();
            if (!Number.isSafeInteger(id) || id < 1) throw new Error("App api_id is a number, for example 1234567.");
            if (!/^[0-9a-f]{32}$/.test(hash)) throw new Error("App api_hash has 32 letters and numbers. Copy all of it.");
            await changeKeys({ id, hash });
            go("phone");
          })}>
            <TextField name="api_id" label="App api_id" inputMode="numeric" autoComplete="off" required />
            <TextField name="api_hash" label="App api_hash" type="password" autoComplete="off" spellCheck={false} required />
            {foot("Continue")}
          </form>
        </Panel>
      )}
      {step === "phone" && (
        <Panel title="Step 2 of 2: Sign in to Telegram">
          <form key="phone" className="space-y-4" onSubmit={submit(async (v) => {
            const digits = v("phone").replace(/\D/g, ""), phone = `+${digits.startsWith("0") ? `6${digits}` : digits}`;
            const hash = await askCode(phone);
            if (!hash) { done(); return; }
            setSent({ phone, hash });
            go("code");
          })}>
            <TextField name="phone" label="Phone number" type="tel" autoComplete="tel" placeholder="012 345 6789" required hint="The number of your Telegram account." />
            {foot("Send me a code", ["Change App ID", "keys"])}
          </form>
        </Panel>
      )}
      {step === "code" && (
        <Panel title="Enter the code">
          <form key="code" className="space-y-4" onSubmit={submit(async (v) => { if (await enterCode(sent.phone, sent.hash, v("code").replace(/\D/g, ""))) done(); else go("password"); })}>
            <TextField name="code" label="Code from Telegram" inputMode="numeric" autoComplete="one-time-code" required hint="Telegram sends it as a message inside your Telegram app." />
            {foot("Sign in", ["Use another number", "phone"])}
          </form>
        </Panel>
      )}
      {step === "password" && (
        <Panel title="Enter your Telegram password">
          <form key="password" className="space-y-4" onSubmit={submit(async (v) => { await enterPassword(v("password")); done(); })}>
            <TextField name="password" label="Two-step password" type="password" autoComplete="off" required hint="Your account has an extra password. It is sent to Telegram only and is not kept." />
            {foot("Sign in", ["Start again", "phone"])}
          </form>
        </Panel>
      )}
      <Panel title="Before you connect">
        <ul className="list-disc space-y-1.5 pl-5 text-sm">
          <li>This page uses the Telegram API with your own account. Your sign-in stays in this browser and is not sent to HartaOS.</li>
          <li>Use your own phone or computer only. Anyone who can use this browser can use this connection.</li>
          <li>Telegram watches accounts that sign in through other apps. Searching when you need to is normal use, but no one can promise there is no risk to the account.</li>
          <li>Only channels and groups are searched. Private chats are not requested.</li>
        </ul>
      </Panel>
    </div>
  );
}

const REFRESHED = "hartaos-grades-day";
function Finder({ initial, name, rules, kept: graded, open, signedOut, left }: { initial: string; name: string; rules: Rules; kept: Deal[]; open?: string; signedOut: () => void; left: () => void }) {
  const [text, setText] = useState(initial);
  const [age, setAge] = useState("90");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [results, setResults] = useState<(LiveResults & { understood: string[]; more: boolean; read: number; q: string }) | null>(null);
  const [picked, setPicked] = useState(ALL);
  const kept = useRef<{ messages: LiveMessage[]; lanes: Lane[]; plan: ReturnType<typeof planSearch>; since: number; q: string } | null>(null);

  const market = useGrading(rules), [grade, setGrade] = useState(GRADE_ALL), [sort, setSort] = useState<Sort>("best");
  const refresh = useRef(market.again), searched = useRef(false);
  useEffect(() => { refresh.current = market.again; });
  // Once a day, the kept grades are compared again while this page is open. A search always goes first.
  useEffect(() => {
    const day = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
    try { if (localStorage.getItem(REFRESHED) === day) return; } catch { return; }
    const wait = setTimeout(() => void staleDeals().then((r) => {
      if (searched.current || !r.ok) return;
      try { localStorage.setItem(REFRESHED, day); } catch {}
      if (r.data.length) void refresh.current(r.data, false);
    }).catch(() => {}), 1500);
    return () => clearTimeout(wait);
  }, []);

  const load = async () => {
    const k = kept.current!;
    setBusy(true); setError("");
    try {
      const lanes: Lane[] = [];
      // One request at a time, so Telegram is never flooded
      for (const [i, lane] of k.lanes.entries()) {
        try { const page = await search(lane.q, lane.where, k.since, lane.next); k.messages.push(...page.messages); if (page.next) lanes.push({ ...lane, next: page.next }); }
        catch (e) { k.lanes = [...lanes, ...k.lanes.slice(i)]; throw e; }
      }
      k.lanes = lanes;
    } catch (e) {
      if (/signed out/.test(say(e))) { signedOut(); return; }
      setError(say(e));
    } finally { setBusy(false); }
    const read = readHits(k.messages, k.plan);
    void market.run([...read.good, ...read.check], k.messages);
    setResults({ ...read, understood: k.plan.intent.understood, more: k.lanes.length > 0, read: k.messages.length, q: k.q });
  };
  const start = (q: string) => {
    const plan = planSearch(q);
    if (!plan.queries.length) { setError("Add a place, for example Setiawangsa bawah 1 juta."); return; }
    kept.current = { messages: [], plan, q, since: Math.floor(Date.now() / 1000) - Number(age) * 86400, lanes: plan.queries.flatMap((x) => (["channels", "groups"] as const).map((where) => ({ q: x, where, next: null }))) };
    searched.current = true; market.reset(); setGrade(GRADE_ALL);
    setResults(null); setPicked(ALL);
    void load();
  };

  const { results: marked, older, settled } = market;
  const deals = useMemo(() => {
    const as = (hits: Hit[]): Deal[] => hits.filter((h) => !older.has(h.key)).map((h) => { const r = marked.get(h.key); return { hit: h, a: r?.a ?? null, track: r?.track ?? null, own: r?.track?.own_grade ?? null }; });
    return { good: as(narrow(results?.good ?? [], picked)), check: as(narrow(results?.check ?? [], picked)) };
  }, [results, picked, marked, older]);
  // Cards keep their place while grades come in, and are put in order when a round is complete
  const placed = useRef<{ settled: number; marks: typeof marked }>({ settled: -1, marks: new Map() });
  const [order, setOrder] = useState<Map<string, number>>(new Map());
  useEffect(() => {
    if (placed.current.settled === settled && marked.size && order.size) return;
    placed.current = { settled, marks: marked };
    setOrder(new Map(sortGrades([...deals.good, ...deals.check], sort, rules).map((d, i) => [d.hit.key, i])));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when a round ends or the person asks
  }, [settled, results, sort, picked]);
  const every = results ? [...results.good, ...results.check].filter((h) => !older.has(h.key)) : [], all = [...deals.good, ...deals.check], line = (x: Deal[]) => pickGrades(x, grade, rules).sort((a, b) => (order.get(a.hit.key) ?? 0) - (order.get(b.hit.key) ?? 0)), good = line(deals.good), check = line(deals.check), sales = all.filter((d) => gradable(d.hit)).length;

  const cards = { rules, busy: Boolean(market.step), step: market.step, again: (d: Deal) => void market.again([d], true, 1), onTrack: (key: string, change: object) => { const r = marked.get(key); if (r?.track) market.put([[key, { ...r, track: { ...r.track, ...change } }]]); } };
  return (
    <div className="space-y-5">
      <form role="search" className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (!busy) start(text); }}>
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-brand" />
            <input value={text} onChange={(e) => setText(e.target.value)} aria-label="Search your Telegram" enterKeyHint="search" autoComplete="off" maxLength={200} placeholder="Setiawangsa bawah 1 juta"
              className="h-13 w-full rounded-xl border border-input bg-card pr-4 pl-12 text-base shadow-xs outline-none placeholder:text-muted-foreground/70 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25" />
          </div>
          <Button type="submit" disabled={busy} aria-label="Search" className="h-13 rounded-xl bg-brand px-5 text-base hover:bg-brand/90 max-sm:px-4">{busy ? <Loader2 className="animate-spin" /> : <Search className="sm:hidden" />}<span className="max-sm:hidden">Search</span></Button>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-muted-foreground">
          <label className="flex items-center gap-2">Posted in<select value={age} onChange={(e) => setAge(e.target.value)} className="h-9 rounded-lg border border-input bg-card px-2.5 text-sm text-foreground">{AGES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
          <span className="flex items-center gap-1">Connected as {name}
            <ConfirmDelete title="Disconnect Telegram?" confirmLabel="Disconnect" success="Telegram disconnected" description="The sign-in is removed from this browser and ended at Telegram."
              action={async () => { try { await disconnect(); } catch { toast.warning("Telegram could not be told. End the session in Telegram: Settings, Devices."); } left(); return { ok: true, data: undefined }; }}
              trigger={<Button variant="ghost" size="sm" className="text-muted-foreground"><Unplug />Disconnect</Button>} />
          </span>
        </div>
      </form>
      {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">{error}</p>}
      {busy && !results && <p role="status" className="flex items-center gap-3 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />Searching your channels and groups</p>}
      {results && (
        <>
          <div>
            <p role="status" className="text-sm font-semibold">{good.length} {good.length === 1 ? "listing fits" : "listings fit"}{check.length > 0 && `, ${check.length} to check`}</p>
            <p className="mt-0.5 text-[13px] text-muted-foreground">Searched for: {results.understood.join(" · ")}. {results.read.toLocaleString()} messages read{results.gone > 0 && `, ${results.gone} already booked or sold left out`}.</p>
          </div>
          {!results.good.length && !results.check.length && <EmptyState icon={SearchX} title="Nothing fits in Telegram" description="Try a wider budget, a nearby area or a longer time." />}
          <PriceCheck q={results.q} hits={every} />
          {every.length > 0 && <LiveFilters hits={every} picked={picked} pick={setPicked} />}
          {sales > 0 && <GradeFilters rules={rules} deals={all} pick={grade} set={setGrade} sort={sort} setSort={setSort} />}
          {sales > 0 && <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[13px] text-muted-foreground">
            <span role="status" className="flex items-center gap-2">{market.step ? <><Loader2 className="size-4 animate-spin" />{market.step}</> : market.updated ? `Prices compared at ${new Date(market.updated).toLocaleTimeString("en-MY", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kuala_Lumpur" })}` : ""}</span>
            {!market.step && !busy && <Button size="sm" variant="ghost" onClick={() => void market.run([...results.good, ...results.check], kept.current!.messages, true)}><RefreshCw />Reanalyse</Button>}
          </div>}
          {market.problem && <p role="alert" className="rounded-lg bg-warn-soft px-4 py-3 text-sm text-warn">Some listings may not be graded. {market.problem}</p>}
          {every.length > 0 && !good.length && !check.length && <EmptyState icon={SearchX} title="None of the results match these filters"><Button variant="outline" className="mt-3 bg-card" onClick={() => { setPicked(ALL); setGrade(GRADE_ALL); }}>Clear filters</Button></EmptyState>}
          <DealCards deals={good} {...cards} />
          {check.length > 0 && <><h2 className="pt-2 text-base font-bold tracking-tight">Check these yourself</h2><DealCards deals={check} {...cards} /></>}
          {results.more && <Button variant="outline" className="bg-card" disabled={busy} onClick={() => void load()}>{busy && <Loader2 className="animate-spin" />}Search older posts</Button>}
        </>
      )}
      {!results && !busy && <GradedListings deals={graded} rules={rules} open={open} market={market} />}
    </div>
  );
}

const day = (s: number) => new Date(s * 1000).toLocaleDateString("en-MY", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kuala_Lumpur" });

export function Cards({ hits, extra }: { hits: Hit[]; extra?: (h: Hit) => React.ReactNode }) {
  if (!hits.length) return null;
  return (
    <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      {hits.map((h) => (
        <li key={h.key} className="flex flex-col rounded-xl border bg-card p-4">
          <p className="flex flex-wrap items-center justify-between gap-2 text-lg font-semibold tabular-nums">{priceText(h)}{h.kind !== "Subsale" && <StatusBadge value={h.kind} />}</p>
          <p className="mt-0.5 font-medium break-words">{h.title}</p>
          <p className="mt-1 text-[13px] text-muted-foreground">{[h.area, ...h.facts].filter(Boolean).join(" · ")}</p>
          {extra?.(h)}
          {h.missing.length > 0 && <p className="mt-2 text-[13px] text-warn">{h.missing.join(". ")}.</p>}
          <p className="mt-3 mb-4 text-[13px] break-words text-muted-foreground">{h.channel} · {day(h.date)}{h.copies > 0 && ` · also posted ${h.copies} more ${h.copies === 1 ? "time" : "times"}`}</p>
          {h.url ? (
            <div className="mt-auto flex gap-2">
              <Button asChild size="sm" className="flex-1"><a href={h.url} target="_blank" rel="noreferrer"><ExternalLink />Open in Telegram</a></Button>
              <Button size="sm" variant="outline" onClick={() => copyText(h.url!, "Link copied")}><Copy />Copy link</Button>
            </div>
          ) : <p className="mt-auto text-[13px] text-muted-foreground">This small group has no post links. Open {h.channel} in Telegram and search there.</p>}
        </li>
      ))}
    </ul>
  );
}
