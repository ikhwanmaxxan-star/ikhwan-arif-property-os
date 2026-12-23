"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import * as db from "./db";
import { demoFunds, demoPrices } from "./demo";
import { addMonths, buildSeries, simulate, type Series, type Sim, type SimFail } from "./finance";
import { quality } from "./import";
import type { ChargeBasis, Freq, Fund, Mode, Prices, Strategy } from "./types";

export type Lang = "ms" | "en";
export type Theme = "dark" | "light";
export type Compliance = { status: "draft" | "review" | "approved"; reviewer: string; date: string; ref: string };
export type Settings = {
  lang: Lang; theme: Theme; mode: Mode; basis: ChargeBasis;
  consultant: { name: string; designation: string; phone: string; regNo: string; agency: string; tagline: string; photo: string | null };
  compliance: Compliance;
};
export type Period = { kind: "years"; n: number } | { kind: "inception" } | { kind: "custom"; start: string; end: string };
export type GoalKind = "retirement" | "education" | "hajj" | "million" | "house" | "freedom" | "custom";
export type Goal = { kind: GoalKind; label: string; age: number; targetAge: number; savings: number; monthly: number; target: number; inflation: number; stepUp: number; rates: [number, number, number]; scenario: 0 | 1 | 2; todayMoney: boolean };
/** Everything about the client in front of you. Held in memory only: closing the app or resetting removes it. */
export type Session = {
  client: string; ids: string[]; slots: Record<string, number>; focus: string | null;
  strategy: Strategy; initial: number; recurring: number; freq: Freq; stepUp: number; period: Period;
  /** null uses each fund's own maximum sales charge. */
  charge: number | null; reinvest: boolean; goal: Goal;
};
export const MAX_FUNDS = 5;
export const DEFAULT_SETTINGS: Settings = {
  lang: "ms", theme: "dark", mode: "demo", basis: "nav",
  consultant: { name: "Ahmad Ikhwan Arif", designation: "Unit Trust Consultant", phone: "", regNo: "", agency: "", tagline: "", photo: null },
  compliance: { status: "draft", reviewer: "", date: "", ref: "" },
};
const DEMO_IDS = ["demo-alpha", "demo-beta", "demo-gamma"];
const newSession = (ids: string[]): Session => ({
  client: "", ids, slots: Object.fromEntries(ids.map((x, i) => [x, i])), focus: ids[0] ?? null,
  strategy: "both", initial: 10000, recurring: 1000, freq: "monthly", stepUp: 0, period: { kind: "years", n: 10 }, charge: null, reinvest: true,
  goal: { kind: "retirement", label: "", age: 35, targetAge: 60, savings: 20000, monthly: 1000, target: 1000000, inflation: 3, stepUp: 0, rates: [4, 6, 8], scenario: 1, todayMoney: false },
});

type Store = {
  settings: Settings; setSettings: (f: (s: Settings) => Settings) => void;
  session: Session; set: (p: Partial<Session>) => void; setGoal: (p: Partial<Goal>) => void; toggleFund: (id: string) => boolean; resetSession: () => void;
  lib: db.Library; reload: () => Promise<void>;
  /** Everything that may be shown to a client in the current mode. */
  funds: Fund[]; benchmarks: Fund[]; get: (id: string | null) => Fund | undefined; series: (id: string) => Series; prices: (id: string) => Prices | undefined;
  selected: Fund[]; demo: boolean;
};
const Ctx = createContext<Store | null>(null);
export const useStore = () => useContext(Ctx)!;
export const useL = () => { const { settings: { lang } } = useStore(); return useCallback((ms: string, en: string) => (lang === "ms" ? ms : en), [lang]); };
export const useLang = () => useStore().settings.lang;

const EMPTY = buildSeries([]);
/** What stops a fund from being confirmed as verified. */
export function blockers(f: Fund, p: Prices | undefined, sources: db.Library["sources"]): ("prices" | "source" | "jump")[] {
  const out: ReturnType<typeof blockers> = [];
  if (!p || p.nav.length < 2) return ["prices"];
  if (!sources.some((s) => s.fundId === f.id && s.kind === "nav" && s.name)) out.push("source");
  // Gaps do not block: returns still work between known dates, and the simulator refuses any period that contains one.
  if (quality(p).some((x) => x.code === "jump")) out.push("jump");
  return out;
}

function readSettings(): Settings {
  try {
    const s = JSON.parse(localStorage.getItem("wl-settings") ?? "{}") as Partial<Settings>;
    return { ...DEFAULT_SETTINGS, ...s, consultant: { ...DEFAULT_SETTINGS.consultant, ...s.consultant }, compliance: { ...DEFAULT_SETTINGS.compliance, ...s.compliance } };
  } catch { return DEFAULT_SETTINGS; }
}

export function StoreProvider({ children, onStorageError }: { children: React.ReactNode; onStorageError: (e: unknown) => void }) {
  const [settings, put] = useState(readSettings);
  const [lib, setLib] = useState<db.Library>({ funds: [], prices: [], sources: [] });
  const [session, setSession] = useState<Session>(() => newSession(readSettings().mode === "demo" ? DEMO_IDS : []));
  const err = useRef(onStorageError);
  useEffect(() => { err.current = onStorageError; });

  const setSettings = useCallback((f: (s: Settings) => Settings) => put(f), []);
  useEffect(() => {
    try { localStorage.setItem("wl-settings", JSON.stringify(settings)); } catch (e) { err.current(e); }
    document.documentElement.dataset.theme = settings.theme;
    document.documentElement.lang = settings.lang;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", settings.theme === "dark" ? "#0b1220" : "#f8fafc");
  }, [settings]);

  const reload = useCallback(async () => setLib(await db.loadLibrary()), []);
  useEffect(() => { db.loadLibrary().then(setLib, (e) => err.current(e)); }, []);

  const data = useMemo(() => {
    const demo = settings.mode === "demo";
    const priceMap = new Map((demo ? demoPrices : lib.prices).map((p) => [p.fundId, p]));
    const all = demo ? demoFunds : lib.funds.filter((f) => f.verifiedAt && !blockers(f, priceMap.get(f.id), lib.sources).length);
    const cache = new Map<string, Series>();
    const byId = new Map(all.map((f) => [f.id, f]));
    return {
      demo, funds: all.filter((f) => f.kind === "fund"), benchmarks: all.filter((f) => f.kind === "benchmark"),
      get: (id: string | null) => (id ? byId.get(id) : undefined), prices: (id: string) => (byId.has(id) ? priceMap.get(id) : undefined),
      series: (id: string) => {
        const p = byId.has(id) ? priceMap.get(id) : undefined;
        if (!p) return EMPTY;
        let s = cache.get(id);
        if (!s) cache.set(id, (s = buildSeries(p.nav, p.dists, p.splits)));
        return s;
      },
    };
  }, [settings.mode, lib]);

  // Switching mode or removing a fund must never leave a hidden fund selected.
  const valid = session.ids.filter((x) => data.get(x));
  const ids = valid.length ? valid : data.demo ? DEMO_IDS : data.funds.slice(0, 3).map((f) => f.id);
  const key = ids.join("|");
  const view = useMemo<Session>(() => {
    const list = key ? key.split("|") : [], slots: Record<string, number> = {}, used = new Set<number>();
    for (const x of list) { const s = session.slots[x]; if (s !== undefined && !used.has(s)) { slots[x] = s; used.add(s); } }
    for (const x of list) if (slots[x] === undefined) { let s = 0; while (used.has(s)) s++; slots[x] = s; used.add(s); }
    return { ...session, ids: list, slots, focus: session.focus && list.includes(session.focus) ? session.focus : list[0] ?? null };
  }, [session, key]);

  const set = useCallback((p: Partial<Session>) => setSession((s) => ({ ...s, ...p })), []);
  const setGoal = useCallback((p: Partial<Goal>) => setSession((s) => ({ ...s, goal: { ...s.goal, ...p } })), []);
  const store: Store = {
    settings, setSettings, session: view, set, setGoal, lib, reload, ...data,
    selected: view.ids.map((x) => data.get(x)!).filter(Boolean),
    resetSession: () => setSession(newSession(data.demo ? DEMO_IDS : data.funds.slice(0, 3).map((f) => f.id))),
    toggleFund: (id) => {
      if (view.ids.includes(id)) { if (view.ids.length === 1) return false; set({ ids: view.ids.filter((x) => x !== id), slots: view.slots }); return true; }
      if (view.ids.length >= MAX_FUNDS) return false;
      set({ ids: [...view.ids, id], slots: view.slots }); return true;
    },
  };
  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

/** The shared window: the same start and end for every selected fund, so no fund is measured over a kinder period. */
export function useWindow() {
  const { selected, series, session: { period } } = useStore();
  return useMemo(() => {
    const s = selected.map((f) => series(f.id)).filter((x) => x.d.length);
    if (!s.length) return null;
    const first = s.reduce((a, x) => (x.d[0] > a ? x.d[0] : a), ""), earliest = s.reduce((a, x) => (x.d[0] < a ? x.d[0] : a), "9999"), last = s.reduce((a, x) => (x.d[x.d.length - 1] < a ? x.d[x.d.length - 1] : a), "9999");
    const end = period.kind === "custom" ? period.end : last;
    const start = period.kind === "custom" ? period.start : period.kind === "inception" ? first : addMonths(last, -12 * period.n);
    return { start, end, first, earliest, last };
  }, [selected, series, period]);
}
export type SimRow = { fund: Fund; sim: Sim | SimFail; charge: number; chargeKnown: boolean };
/** The plan replayed on every selected fund with identical payments and dates. */
export function useSims(): SimRow[] {
  const { selected, series, session: s, settings: { basis } } = useStore();
  const w = useWindow();
  const { strategy, initial, recurring, freq, stepUp, charge, reinvest } = s;
  return useMemo(() => selected.map((fund) => {
    const c = charge ?? fund.salesCharge ?? 0;
    return { fund, charge: c, chargeKnown: charge !== null || fund.salesCharge !== null, sim: w ? simulate(series(fund.id), { strategy, initial, recurring, freq, stepUp, start: w.start, end: w.end, charge: c, basis, reinvest }) : { ok: false as const, reason: "no-data" as const } };
  }), [selected, series, w, strategy, initial, recurring, freq, stepUp, charge, reinvest, basis]);
}
