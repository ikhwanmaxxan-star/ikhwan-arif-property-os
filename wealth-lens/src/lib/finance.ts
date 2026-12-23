/** Every calculation in Wealth Lens. Pure functions, no fabricated values: when the data cannot answer, the answer is null. */
import type { Distribution, NavPoint, Plan, Split } from "./types.ts";

const DAY = 86400000;
export const YEAR_DAYS = 365.25;
/** A price may be this many days away from the wanted date (weekends, long holidays) before we call it missing. */
export const TOLERANCE_DAYS = 10;

export const dayNum = (d: string) => Math.round(Date.parse(d + "T00:00:00Z") / DAY);
export const fromDay = (n: number) => new Date(n * DAY).toISOString().slice(0, 10);
export const daysBetween = (a: string, b: string) => dayNum(b) - dayNum(a);
export const yearsBetween = (a: string, b: string) => daysBetween(a, b) / YEAR_DAYS;

/** Calendar months, clamped to the end of the month: 31 Jan + 1 month = 28/29 Feb. */
export function addMonths(d: string, n: number): string {
  const [y, m, day] = d.split("-").map(Number);
  const t = y * 12 + (m - 1) + n;
  const ny = Math.floor(t / 12), nm = t - ny * 12;
  const last = new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate();
  return `${String(ny).padStart(4, "0")}-${String(nm + 1).padStart(2, "0")}-${String(Math.min(day, last)).padStart(2, "0")}`;
}

/**
 * Prices plus the total-return index. `units[i]` is what one unit bought on the first day has become by day i,
 * after unit splits and with every distribution reinvested at that day's NAV.
 */
export type Series = { d: string[]; nav: number[]; units: number[]; tri: number[]; events: Map<number, { dist: number; ratio: number }> };

export function buildSeries(navs: NavPoint[], dists: Distribution[] = [], splits: Split[] = []): Series {
  const seen = new Map<string, number>();
  for (const p of navs) if (p.nav > 0 && Number.isFinite(p.nav)) seen.set(p.d, p.nav);
  const d = [...seen.keys()].sort();
  const nav = d.map((x) => seen.get(x)!);
  const events: Series["events"] = new Map();
  const s: Series = { d, nav, units: [], tri: [], events };
  const put = (date: string, dist: number, ratio: number) => {
    // An event before the first price, or after the last, touches no unit we can value.
    if (!d.length || date <= d[0] || date > d[d.length - 1]) return;
    const i = onOrAfter(s, date);
    const e = events.get(i) ?? { dist: 0, ratio: 1 };
    events.set(i, { dist: e.dist + dist, ratio: e.ratio * ratio });
  };
  for (const x of dists) if (x.perUnit > 0) put(x.d, x.perUnit, 1);
  for (const x of splits) if (x.ratio > 0) put(x.d, 0, x.ratio);
  let u = 1;
  for (let i = 0; i < d.length; i++) {
    const e = events.get(i);
    if (e) u *= e.ratio + e.dist / nav[i];
    s.units.push(u);
    s.tri.push(u * nav[i]);
  }
  return s;
}

/** Index of the last price on or before the date, or -1. */
export function onOrBefore(s: Series, date: string): number {
  let lo = 0, hi = s.d.length - 1, r = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (s.d[m] <= date) { r = m; lo = m + 1; } else hi = m - 1; }
  return r;
}
/** Index of the first price on or after the date, or -1. */
export function onOrAfter(s: Series, date: string): number {
  const i = onOrBefore(s, date);
  if (i >= 0 && s.d[i] === date) return i;
  return i + 1 < s.d.length ? i + 1 : -1;
}
/** Valuation index: the last price on or before the date, unless it is stale. */
export function valueIndex(s: Series, date: string): number {
  const i = onOrBefore(s, date);
  return i >= 0 && daysBetween(s.d[i], date) <= TOLERANCE_DAYS ? i : -1;
}

/** Total return between two dates (distributions reinvested, before sales charge). Null when either price is missing. */
export function totalReturn(s: Series, start: string, end: string): number | null {
  const a = valueIndex(s, start), b = valueIndex(s, end);
  return a < 0 || b < 0 || a >= b ? null : s.tri[b] / s.tri[a] - 1;
}
/** Periods under a year are not annualised: that would turn a short lucky run into a big yearly figure. */
export function annualise(total: number, years: number): number | null {
  if (years < 0.997 || total <= -1) return null;
  return Math.pow(1 + total, 1 / years) - 1;
}
export function cagr(s: Series, start: string, end: string): number | null {
  const r = totalReturn(s, start, end);
  return r === null ? null : annualise(r, yearsBetween(start, end));
}
export const trailing = (s: Series, end: string, years: number) => totalReturn(s, addMonths(end, -12 * years), end);
export const ytd = (s: Series, end: string) => totalReturn(s, `${Number(end.slice(0, 4)) - 1}-12-31`, end);

/** Worst fall from a peak, as a negative number (0 when it never fell). */
export function maxDrawdown(s: Series, start: string, end: string): number | null {
  const a = valueIndex(s, start), b = valueIndex(s, end);
  if (a < 0 || b <= a) return null;
  let peak = -Infinity, worst = 0;
  for (let i = a; i <= b; i++) { peak = Math.max(peak, s.tri[i]); worst = Math.min(worst, s.tri[i] / peak - 1); }
  return worst;
}

export type PeriodReturn = { key: string; start: string; end: string; r: number; partial: boolean };
/** Returns per calendar month ("2024-03") or year ("2024"). The first and last may cover only part of the period. */
export function periodReturns(s: Series, by: "month" | "year", start?: string, end?: string): PeriodReturn[] {
  const n = by === "month" ? 7 : 4;
  const a = start ? onOrBefore(s, start) >= 0 ? onOrBefore(s, start) : 0 : 0;
  const b = end ? onOrBefore(s, end) : s.d.length - 1;
  if (b <= a) return [];
  const last: number[] = [];
  for (let i = a; i <= b; i++) if (i === b || s.d[i].slice(0, n) !== s.d[i + 1].slice(0, n)) last.push(i);
  const out: PeriodReturn[] = [];
  let prev = a;
  for (const i of last) {
    const key = s.d[i].slice(0, n);
    if (i > prev) {
      const opening = by === "month" ? `${key}-01` : `${key}-01-01`;
      const close = by === "month" ? fromDay(dayNum(addMonths(opening, 1)) - 1) : `${key}-12-31`;
      const partial = s.d[prev] >= opening || daysBetween(s.d[prev], opening) > TOLERANCE_DAYS || daysBetween(s.d[i], close) > 5;
      out.push({ key, start: s.d[prev], end: s.d[i], r: s.tri[i] / s.tri[prev] - 1, partial });
    }
    prev = i;
  }
  return out;
}
/** Standard deviation of full monthly returns x sqrt(12). Needs at least 12 months. */
export function volatility(s: Series, start: string, end: string): number | null {
  const m = periodReturns(s, "month", start, end).filter((x) => !x.partial).map((x) => x.r);
  if (m.length < 12) return null;
  const mean = m.reduce((a, b) => a + b, 0) / m.length;
  return Math.sqrt(m.reduce((a, b) => a + (b - mean) ** 2, 0) / (m.length - 1)) * Math.sqrt(12);
}

export type Flow = { d: string; amount: number };
/** Money-weighted yearly return. Money paid in is negative, money back is positive. Null when there is no single sensible answer. */
export function xirr(flows: Flow[]): number | null {
  const f = flows.filter((x) => x.amount !== 0);
  if (!f.some((x) => x.amount > 0) || !f.some((x) => x.amount < 0)) return null;
  const t0 = Math.min(...f.map((x) => dayNum(x.d)));
  const pts = f.map((x) => ({ t: (dayNum(x.d) - t0) / 365, a: x.amount }));
  const npv = (r: number) => pts.reduce((s, p) => s + p.a * Math.pow(1 + r, -p.t), 0);
  let lo = -0.9999, hi = 1, flo = npv(lo), fhi = npv(hi);
  while (flo * fhi > 0 && hi < 1e6) { hi *= 4; fhi = npv(hi); }
  if (!Number.isFinite(flo)) { lo = -0.99; flo = npv(lo); }
  if (flo * fhi > 0) return null;
  for (let i = 0; i < 200 && hi - lo > 1e-12; i++) {
    const m = (lo + hi) / 2, v = npv(m);
    if (v === 0) return m;
    if (v * flo > 0) { lo = m; flo = v; } else hi = m;
  }
  return (lo + hi) / 2;
}

/** Payment dates and amounts. The first recurring payment falls on the start date, so 10 years monthly is exactly 120 payments. */
export function schedule(p: Plan): Flow[] {
  const out: Flow[] = [];
  if (p.strategy !== "dca" && p.initial > 0) out.push({ d: p.start, amount: p.initial });
  if (p.strategy !== "lump" && p.recurring > 0) {
    const step = p.freq === "monthly" ? 1 : p.freq === "quarterly" ? 3 : 12;
    for (let m = 0; ; m += step) {
      const d = addMonths(p.start, m);
      if (d >= p.end) break;
      out.push({ d, amount: p.recurring * Math.pow(1 + p.stepUp / 100, Math.floor(m / 12)) });
    }
  }
  return out;
}

export type SimReason = "no-data" | "starts-later" | "ends-earlier" | "gap" | "no-money" | "bad-range";
export type SimPoint = { d: string; paid: number; value: number };
export type Sim = {
  ok: true; start: string; end: string; paid: number; charges: number; net: number; units: number; cash: number;
  value: number; profit: number; absolute: number; xirr: number | null; fundAnnual: number | null; fundTotal: number | null;
  payments: number; points: SimPoint[];
};
export type SimFail = { ok: false; reason: SimReason; date?: string };

/**
 * Replays the plan on real prices. Each payment buys at the first NAV on or after its date (non-trading days move forward).
 * The management fee is already inside NAV, so only the sales charge is deducted.
 */
export function simulate(s: Series, p: Plan): Sim | SimFail {
  if (!s.d.length) return { ok: false, reason: "no-data" };
  if (!(p.start < p.end)) return { ok: false, reason: "bad-range" };
  const flows = schedule(p);
  if (!flows.length) return { ok: false, reason: "no-money" };
  const first = onOrAfter(s, p.start);
  if (first < 0) return { ok: false, reason: "ends-earlier", date: s.d[s.d.length - 1] };
  if (daysBetween(p.start, s.d[first]) > TOLERANCE_DAYS) return { ok: false, reason: first === 0 ? "starts-later" : "gap", date: s.d[first] };
  const last = valueIndex(s, p.end);
  if (last < 0) return { ok: false, reason: s.d[s.d.length - 1] < p.end ? "ends-earlier" : "gap", date: s.d[onOrBefore(s, p.end)] };
  if (last <= first) return { ok: false, reason: "bad-range" };
  for (let i = first + 1; i <= last; i++) if (daysBetween(s.d[i - 1], s.d[i]) > TOLERANCE_DAYS) return { ok: false, reason: "gap", date: s.d[i - 1] };

  const buys = new Map<number, number>();
  for (const f of flows) {
    // Near the end the next NAV can fall outside the period; that payment then buys at the final NAV.
    const i = Math.min(onOrAfter(s, f.d) < 0 ? last : onOrAfter(s, f.d), last);
    buys.set(i, (buys.get(i) ?? 0) + f.amount);
  }
  const c = p.charge / 100;
  let units = 0, paid = 0, net = 0, cash = 0;
  const cashflows: Flow[] = [], points: SimPoint[] = [];
  for (let i = first; i <= last; i++) {
    const e = i > first ? s.events.get(i) : undefined;
    if (e) {
      const payout = units * e.dist;
      units *= e.ratio;
      if (payout > 0) {
        if (p.reinvest) units += payout / s.nav[i];
        else { cash += payout; cashflows.push({ d: s.d[i], amount: payout }); }
      }
    }
    const amount = buys.get(i);
    if (amount) {
      const n = p.basis === "nav" ? amount / (1 + c) : amount * (1 - c);
      units += n / s.nav[i]; paid += amount; net += n;
      cashflows.push({ d: s.d[i], amount: -amount });
    }
    points.push({ d: s.d[i], paid, value: units * s.nav[i] + cash });
  }
  const value = units * s.nav[last] + cash;
  const years = yearsBetween(s.d[first], s.d[last]);
  cashflows.push({ d: s.d[last], amount: value - cash });
  const fundTotal = s.tri[last] / s.tri[first] - 1;
  return {
    ok: true, start: s.d[first], end: s.d[last], paid, charges: paid - net, net, units, cash, value,
    profit: value - paid, absolute: value / paid - 1, xirr: years < 0.98 ? null : xirr(cashflows),
    fundTotal, fundAnnual: annualise(fundTotal, years), payments: flows.length, points,
  };
}

// ---------- Goal planning: hypothetical, constant rates ----------

export type GoalInput = { savings: number; monthly: number; stepUp: number; rate: number; months: number; /** Months before the monthly payments begin. */ delay?: number };
export type GoalPoint = { m: number; paid: number; value: number };
/** The yearly rate is an effective rate: 6% means RM100 becomes exactly RM106 after 12 months. Payments go in at the start of each month. */
export const monthlyRate = (annualPct: number) => Math.pow(1 + annualPct / 100, 1 / 12) - 1;

export function project(g: GoalInput): GoalPoint[] {
  const i = monthlyRate(g.rate), delay = g.delay ?? 0;
  let value = g.savings, paid = g.savings;
  const out: GoalPoint[] = [{ m: 0, paid, value }];
  for (let m = 0; m < g.months; m++) {
    const pay = m >= delay ? g.monthly * Math.pow(1 + g.stepUp / 100, Math.floor((m - delay) / 12)) : 0;
    value = (value + pay) * (1 + i); paid += pay;
    out.push({ m: m + 1, paid, value });
  }
  return out;
}
export const finalValue = (g: GoalInput) => project(g)[Math.max(0, g.months)];

/** Monthly payment needed to reach the target. 0 when savings alone are enough, null when no time is left. */
export function requiredMonthly(g: Omit<GoalInput, "monthly">, target: number): number | null {
  if (g.months - (g.delay ?? 0) <= 0) return finalValue({ ...g, monthly: 0 }).value >= target ? 0 : null;
  const base = finalValue({ ...g, monthly: 0 }).value;
  if (base >= target) return 0;
  return (target - base) / (finalValue({ ...g, monthly: 1 }).value - base);
}
/** Whole months until the target is reached, or null if not within maxMonths. */
export function monthsToTarget(g: Omit<GoalInput, "months">, target: number, maxMonths: number): number | null {
  return project({ ...g, months: maxMonths }).find((p) => p.value >= target)?.m ?? null;
}
/** What a future amount buys in today's money. */
export const realValue = (v: number, inflation: number, months: number) => v / Math.pow(1 + inflation / 100, months / 12);
export const inflate = (v: number, inflation: number, months: number) => v * Math.pow(1 + inflation / 100, months / 12);
