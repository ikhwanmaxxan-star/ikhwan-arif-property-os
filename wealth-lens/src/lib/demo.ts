/** Fictional funds for Demo Mode. Prices come from a seeded random walk: they describe no real fund and no real market. */
import { dayNum, fromDay } from "./finance.ts";
import type { Distribution, Fund, NavPoint, Prices, Split } from "./types.ts";

export const DEMO_END = "2026-11-30";

function rng(seed: number) {
  let a = seed;
  const u = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return () => Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u());
}
type Spec = { id: string; seed: number; start: string; years: [drift: number, vol: number][]; payout: number; split?: Split; /** Seed of the fund an index moves with. */ follows?: number };

/** Each entry in `years` is one year's average drift and volatility, so demo funds have good, flat and bad stretches. */
function walk(s: Spec): Prices {
  const own = rng(s.seed), lead = s.follows ? rng(s.follows) : null, z = () => (lead ? 0.93 * lead() + 0.3676 * own() : own()), nav: NavPoint[] = [], dists: Distribution[] = [];
  let v = 0.25;
  for (let n = dayNum(s.start), k = 0; n <= dayNum(DEMO_END); n++) {
    const w = new Date(n * 864e5).getUTCDay();
    if (w === 0 || w === 6) continue;
    const d = fromDay(n), [mu, vol] = s.years[Math.min(Math.floor(k / 261), s.years.length - 1)];
    if (k++ > 0) v *= Math.exp((mu - (vol * vol) / 2) / 261 + (vol / Math.sqrt(261)) * z());
    if (s.payout && /-05-2[4-8]$/.test(d) && !dists.some((x) => x.d.slice(0, 4) === d.slice(0, 4)) && k > 200) {
      const perUnit = Math.round(v * s.payout * 1e4) / 1e4;
      dists.push({ d, perUnit }); v -= perUnit;
    }
    if (s.split && d === s.split.d) v /= s.split.ratio;
    nav.push({ d, nav: Math.round(v * 1e4) / 1e4 });
  }
  return { fundId: s.id, nav, dists, splits: s.split ? [s.split] : [] };
}

const eq: Spec["years"] = [[0.12, 0.13], [0.09, 0.14], [-0.24, 0.24], [0.2, 0.18], [0.1, 0.12], [0.02, 0.14], [0.11, 0.1], [0.1, 0.1], [-0.03, 0.12], [0.03, 0.13], [0.01, 0.11], [0.14, 0.1], [-0.12, 0.13], [0.06, 0.12], [0.1, 0.2], [0.05, 0.14], [-0.08, 0.14], [0.07, 0.11], [0.13, 0.12], [0.02, 0.13], [0.09, 0.12]];
const inc: Spec["years"] = [[0.05, 0.035], [0.045, 0.035], [0.02, 0.05], [0.06, 0.04], [0.05, 0.03], [0.045, 0.03], [0.05, 0.03], [0.02, 0.04], [0.045, 0.03], [0.04, 0.03], [0.045, 0.03], [0.05, 0.03], [0.05, 0.03], [0.07, 0.035], [0.05, 0.045], [-0.01, 0.04], [0.0, 0.045], [0.05, 0.035], [0.045, 0.03], [0.045, 0.03], [0.04, 0.03]];
const tech: Spec["years"] = [[0.1, 0.18], [0.16, 0.18], [0.04, 0.2], [0.08, 0.2], [0.22, 0.17], [-0.06, 0.23], [0.24, 0.2], [0.26, 0.29], [0.1, 0.23], [-0.34, 0.29], [0.2, 0.23], [0.16, 0.2], [0.04, 0.23], [0.1, 0.2]];
const lower = (y: Spec["years"], mu: number, k: number): Spec["years"] => y.map(([m, v]) => [m * 0.9 + mu, v * k]);

export const demoPrices: Prices[] = [
  walk({ id: "demo-alpha", seed: 11, start: "2006-01-02", years: eq, payout: 0.028, split: { d: "2014-07-15", ratio: 2 } }),
  walk({ id: "demo-beta", seed: 23, start: "2006-01-02", years: inc, payout: 0.032 }),
  walk({ id: "demo-gamma", seed: 26, start: "2013-03-04", years: tech, payout: 0 }),
  walk({ id: "demo-index-equity", seed: 77, follows: 11, start: "2006-01-02", years: lower(eq, 0, 0.95), payout: 0 }),
  walk({ id: "demo-index-income", seed: 78, follows: 23, start: "2006-01-02", years: lower(inc, -0.004, 0.5), payout: 0 }),
  walk({ id: "demo-index-tech", seed: 79, follows: 26, start: "2013-03-04", years: lower(tech, 0.01, 0.95), payout: 0 }),
];

const base = {
  demo: true, isin: null, shareClass: "MYR", currency: "MYR", sizeDate: DEMO_END, factSheetUrl: null, phsUrl: null, sourceUrl: null, launchDate: "2006-01-02",
  profileNote: "Fictional", verifiedAt: null, verifiedBy: null, technology: false, provider: "Demo Provider", manager: "Demo Manager",
} as const;
const index = (id: string, name: string, launchDate = "2006-01-02"): Fund => ({
  ...base, id, name, launchDate, kind: "benchmark", code: null, objective: null, assetClass: null, region: null, shariah: null, risk: null, sizeM: null, mgmtFee: null, trusteeFee: null, salesCharge: null, benchmarkId: null, benchmarkName: null, holdings: [], sectors: [], countries: [], manager: null,
});
const list = (prefix: string, p: number[]) => p.map((pct, i) => ({ name: `${prefix} ${String.fromCharCode(65 + i)}`, pct }));

export const demoFunds: Fund[] = [
  { ...base, id: "demo-alpha", kind: "fund", name: "Fund Alpha", code: "DEMO-A", objective: "Fictional example: long-term growth from a portfolio of Malaysian shares.", assetClass: "equity", region: "my", shariah: true, risk: 4, sizeM: 850, mgmtFee: 1.5, trusteeFee: 0.06, salesCharge: 5.5, benchmarkId: "demo-index-equity", benchmarkName: "Demo Equity Index",
    holdings: list("Demo Company", [7.8, 6.9, 6.1, 5.4, 4.9, 4.6, 4.2, 3.9, 3.5, 3.1]), sectors: [{ name: "Financials", pct: 24 }, { name: "Industrials", pct: 21 }, { name: "Technology", pct: 17 }, { name: "Consumer", pct: 14 }, { name: "Utilities", pct: 12 }, { name: "Cash", pct: 12 }], countries: [{ name: "Malaysia", pct: 91 }, { name: "Cash", pct: 9 }] },
  { ...base, id: "demo-beta", kind: "fund", name: "Fund Beta", code: "DEMO-B", objective: "Fictional example: steady income from a portfolio of sukuk.", assetClass: "sukuk", region: "my", shariah: true, risk: 2, sizeM: 1240, mgmtFee: 0.75, trusteeFee: 0.05, salesCharge: 1, benchmarkId: "demo-index-income", benchmarkName: "Demo Income Index",
    holdings: list("Demo Sukuk", [9.2, 8.4, 7.7, 7.1, 6.0, 5.8, 5.1, 4.7, 4.4, 4.0]), sectors: [{ name: "Corporate sukuk", pct: 58 }, { name: "Government sukuk", pct: 32 }, { name: "Cash", pct: 10 }], countries: [{ name: "Malaysia", pct: 100 }] },
  { ...base, id: "demo-gamma", kind: "fund", name: "Fund Gamma", code: "DEMO-C", launchDate: "2013-03-04", technology: true, objective: "Fictional example: growth from technology shares around the world.", assetClass: "equity", region: "global", shariah: false, risk: 5, sizeM: 410, mgmtFee: 1.8, trusteeFee: 0.06, salesCharge: 5, benchmarkId: "demo-index-tech", benchmarkName: "Demo Technology Index",
    holdings: list("Demo Tech", [8.9, 8.1, 7.2, 6.6, 5.9, 5.0, 4.4, 4.1, 3.6, 3.2]), sectors: [{ name: "Software", pct: 38 }, { name: "Semiconductors", pct: 27 }, { name: "Internet", pct: 20 }, { name: "Hardware", pct: 9 }, { name: "Cash", pct: 6 }], countries: [{ name: "United States", pct: 62 }, { name: "Taiwan", pct: 12 }, { name: "Japan", pct: 9 }, { name: "Netherlands", pct: 7 }, { name: "Others", pct: 10 }] },
  index("demo-index-equity", "Demo Equity Index"), index("demo-index-income", "Demo Income Index"), index("demo-index-tech", "Demo Technology Index", "2013-03-04"),
];
