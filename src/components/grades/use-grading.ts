"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { closeDeals, marketFor, saveGrades } from "@/lib/actions/grades";
import { dealRow, gradable, type Deal, type DealTrack } from "@/lib/deal";
import { analyse, nameOf, spokenName, unitsOf, type Analysis, type Market, type Rules, type Unit } from "@/lib/grading";
import { search } from "@/lib/telegram-client";
import { type Hit, type LiveMessage, planSearch, readHits } from "@/lib/telegram-live";

export type Result = { a: Analysis; track: DealTrack | null; hit: Hit };
/** Everything a set of messages offers, whatever the buyer asked for: a budget would hide the dearer homes and make every price look normal. */
const readAll = (m: LiveMessage[]) => { const p = planSearch(""); const r = readHits(m, { ...p, intent: { ...p.intent, terms: [], filters: {} }, places: [], names: [], queries: [] }); return { hits: [...r.good, ...r.check], closed: r.closed }; };
const DAY = 864e5, PROJECTS = 8;
/** Ads of one development, found once a day and used for every home in it. Kept in this browser's memory only. */
const developments = new Map<string, { at: number; hits: Hit[]; closed: string[] }>();
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const clock = () => Date.now();
class Stopped extends Error {}

/** Compares ads with the market after the results are on the screen, so a search is never slower. */
export function useGrading(rules: Rules) {
  const [results, setResults] = useState<Map<string, Result>>(new Map());
  const [step, setStep] = useState(""), [problem, setProblem] = useState(""), [settled, setSettled] = useState(0), [updated, setUpdated] = useState<number | null>(null);
  /** Posts that were replaced by a newer one of the same home, at another price. */
  const [older, setOlder] = useState<Set<string>>(new Set());
  const turn = useRef(0), pool = useRef(new Map<string, Hit>()), markets = useRef(new Map<string, Market>());
  useEffect(() => () => { turn.current++; }, []);
  const stop = useCallback(() => { turn.current++; setStep(""); }, []);
  const reset = useCallback(() => { stop(); pool.current = new Map(); setResults(new Map()); setOlder(new Set()); setProblem(""); setUpdated(null); }, [stop]);
  const put = (rows: [string, Result][]) => setResults((old) => { const m = new Map(old); for (const [k, r] of rows) m.set(k, { ...r, track: r.track ?? m.get(k)?.track ?? null }); return m; });

  /** One request at a time and a short rest between them, so Telegram is never flooded. */
  const development = async (h: Hit, mine: number, fresh: boolean) => {
    const name = spokenName(h), key = `${h.ask?.state}|${nameOf(h)}`, old = developments.get(key);
    if (!name) return [];
    if (old && !fresh && clock() - old.at < DAY) return add(old.hits);
    const messages: LiveMessage[] = [], since = Math.floor((clock() - rules.days * DAY) / 1000);
    for (const q of planSearch(name).queries.slice(0, 2)) for (const where of ["channels", "groups"] as const) {
      if (mine !== turn.current) throw new Stopped();
      messages.push(...(await search(q, where, since, null)).messages);
      await pause(350);
    }
    const r = readAll(messages);
    developments.set(key, { at: clock(), ...r });
    if (r.closed.length) void closeDeals(r.closed).catch(() => {});
    return add(r.hits);
  };
  const add = (hits: Hit[]) => { for (const h of hits) if (!pool.current.has(h.key)) pool.current.set(h.key, h); return hits; };

  const compare = async (hits: Hit[], mine: number, say: (done: number) => void) => {
    const todo = hits.filter((h) => !markets.current.has(h.key));
    for (let i = 0; i < todo.length; i += 10) { // small, to stay well inside the database time limit
      if (mine !== turn.current) throw new Stopped();
      say(hits.length - todo.length + i);
      const part = todo.slice(i, i + 10), r = await marketFor(part.map((h) => ({ ...h.ask!, project_name: h.ask!.project_name ?? (/^bandar baru wangsa maju seksyen/.test(spokenName(h)) ? spokenName(h) : null), source_url: h.url })));
      if (!r.ok) throw new Error(r.error);
      part.forEach((h, n) => markets.current.set(h.key, r.data[n]));
    }
  };
  const grade = (hits: Hit[], units: Map<string, Unit>) => { const all = [...pool.current.values()]; return hits.map((h): [string, Result] => [h.key, { hit: h, a: analyse(h, markets.current.get(h.key) ?? { sales: [], asks: [] }, all, units, rules), track: null }]); };
  const keep = async (rows: [string, Result][], units: Map<string, Unit>, mine: number) => {
    for (let i = 0; i < rows.length; i += 25) {
      if (mine !== turn.current) throw new Stopped();
      const part = rows.slice(i, i + 25), sent = part.map(([, r]) => dealRow(r.hit, r.a, units.get(r.hit.key))), r = await saveGrades(sent);
      if (!r.ok) throw new Error(r.error);
      put(part.map(([k, x], n) => [k, { ...x, track: r.data.find((d) => d.unit_key === sent[n].unit_key) ?? null }]));
    }
  };

  const work = async (go: (mine: number) => Promise<void>) => {
    const mine = ++turn.current;
    setProblem("");
    try { await go(mine); if (mine === turn.current) setUpdated(clock()); }
    catch (e) { if (!(e instanceof Stopped) && mine === turn.current) setProblem(e instanceof Error && e.message ? e.message : "The comparison stopped. Press Reanalyse to try again."); }
    finally { if (mine === turn.current) { setStep(""); setSettled((n) => n + 1); } }
  };

  /** Grades what a search found: with the ads already read first, then with more ads from the same developments. */
  const run = (found: Hit[], messages: LiveMessage[], fresh = false) => work(async (mine) => {
    const read = readAll(messages);
    add(read.hits); add(found);
    if (fresh) markets.current.clear();
    if (read.closed.length) void closeDeals(read.closed).catch(() => {});
    const hits = found.filter(gradable);
    if (!hits.length) return;
    await compare(hits, mine, (n) => setStep(`Comparing prices: ${n} of ${hits.length}`));
    if (mine !== turn.current) return;
    let units = unitsOf([...pool.current.values()]), rows = grade(hits, units);
    setOlder(new Set([...units].filter(([k, u]) => u.hit.key !== k).map(([k]) => k)));
    put(rows); setSettled((n) => n + 1);
    // Homes with enough completed sales come first, as only those can be graded. The others still show how they compare with other ads
    const short = new Map<string, Hit>();
    const first = (a: Analysis) => (a.found.sales >= rules.salesMedium ? 1000 : 0) + (a.sale?.discount ?? -99);
    for (const [, { hit, a }] of [...rows].sort(([, x], [, y]) => first(y.a) - first(x.a))) if (hit.kind === "Subsale" && a.found.ads < rules.adsHigh && nameOf(hit)) { const k = nameOf(hit); if (!short.has(k)) short.set(k, hit); }
    let flood: unknown = null;
    for (const [i, h] of [...short.values()].slice(0, PROJECTS).entries()) {
      setStep(`Finding competing ads: development ${i + 1} of ${Math.min(short.size, PROJECTS)}`);
      try { await development(h, mine, fresh); } catch (e) { if (e instanceof Stopped) throw e; flood = e; break; } // what was found so far is still graded and kept
    }
    units = unitsOf([...pool.current.values()]); rows = grade(hits, units);
    put(rows);
    setStep("Keeping the results");
    // The newest post stands for a home that was posted before
    await keep(rows.filter(([, r]) => (units.get(r.hit.key)?.hit.key ?? r.hit.key) === r.hit.key), units, mine);
    if (flood) throw flood;
  });

  /** Looks for the newest post of homes that were graded before, and grades them again. */
  const again = (deals: Deal[], fresh: boolean, most = PROJECTS) => work(async (mine) => {
    const groups = new Map<string, Deal[]>();
    for (const d of deals) { const k = nameOf(d.hit) || d.hit.key; groups.set(k, [...(groups.get(k) ?? []), d]); }
    const closed = new Set<string>();
    for (const [i, group] of [...groups.values()].slice(0, most).entries()) {
      setStep(groups.size === 1 ? "Comparing with today's prices" : `Updating your graded listings: development ${i + 1} of ${Math.min(groups.size, most)}`);
      const found = await development(group[0].hit, mine, fresh);
      developments.get(`${group[0].hit.ask?.state}|${nameOf(group[0].hit)}`)?.closed.forEach((u) => closed.add(u));
      const units = unitsOf([...pool.current.values()]), newest = [...new Set(units.values())];
      const now = group.filter((d) => !(d.hit.url && closed.has(d.hit.url))).map((d): [Deal, Hit] => {
        const same = found.find((h) => h.url && h.url === d.hit.url && (h.more.single || h.title === d.hit.title)) ?? pool.current.get(d.hit.key);
        return [d, newest.find((u) => u.key === d.hit.key || (same && units.get(same.key) === u))?.hit ?? same ?? d.hit];
      });
      now.forEach(([, h]) => { if (fresh) markets.current.delete(h.key); add([h]); });
      const all = unitsOf([...pool.current.values()]);
      await compare(now.map(([, h]) => h), mine, () => {});
      const rows = grade(now.map(([, h]) => h), all).map(([, r], n): [string, Result] => [now[n][0].hit.key, r]);
      // A home that was not seen again keeps its own key
      const seen = new Map(all); for (const [d, h] of now) if (h === d.hit && !h.key.includes("/")) seen.set(h.key, { key: d.hit.key, hit: h, earlier: [] });
      await keep(rows, seen, mine);
    }
  });
  return { results, older, step, problem, settled, updated, run, again, stop, reset, put };
}
