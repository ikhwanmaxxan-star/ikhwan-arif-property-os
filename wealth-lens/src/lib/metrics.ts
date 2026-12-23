import { annualise, cagr, maxDrawdown, totalReturn, trailing, volatility, yearsBetween, ytd, type Series } from "./finance.ts";
import type { Fund } from "./types.ts";

export type Metrics = { ytd: number | null; y1: number | null; y3: number | null; y5: number | null; y10: number | null; cagr: number | null; drawdown: number | null; vol: number | null };
/** Every figure ends on the same date for every fund. CAGR, drawdown and volatility also start on the same date. */
export function metrics(s: Series, asOf: string, from: string): Metrics {
  return { ytd: ytd(s, asOf), y1: trailing(s, asOf, 1), y3: trailing(s, asOf, 3), y5: trailing(s, asOf, 5), y10: trailing(s, asOf, 10), cagr: cagr(s, from, asOf), drawdown: maxDrawdown(s, from, asOf), vol: volatility(s, from, asOf) };
}
export const yearly = (r: number | null, n: number) => (r === null ? null : annualise(r, n));
export type SortKey = "name" | "manager" | "category" | "shariah" | "launch" | "size" | "risk" | keyof Metrics | "fee" | "charge" | "benchmark";
/** Which end of a column is better. Risk rating, size and dates have no better end: that depends on the client. */
export const BETTER: Partial<Record<SortKey, "high" | "low">> = { ytd: "high", y1: "high", y3: "high", y5: "high", y10: "high", cagr: "high", drawdown: "high", vol: "low", fee: "low", charge: "low" };
export function sortValue(f: Fund, m: Metrics, k: SortKey): string | number | null {
  switch (k) {
    case "name": return f.name; case "manager": return f.manager ?? f.provider; case "category": return `${f.assetClass ?? ""}${f.region ?? ""}`; case "shariah": return f.shariah === null ? null : f.shariah ? 1 : 0;
    case "launch": return f.launchDate; case "size": return f.sizeM; case "risk": return f.risk; case "fee": return f.mgmtFee; case "charge": return f.salesCharge; case "benchmark": return f.benchmarkName; default: return m[k];
  }
}
/** Missing values always go last. */
export function compare(a: string | number | null, b: string | number | null, dir: 1 | -1) { if (a === null || b === null) return a === b ? 0 : a === null ? 1 : -1; return (typeof a === "string" ? a.localeCompare(String(b)) : a - Number(b)) * dir; }
/** Best value among funds that have one. No winner when only one fund can be measured, or all tie. */
export function best(values: (number | null)[], k: SortKey): number | null {
  const v = values.filter((x): x is number => x !== null), d = BETTER[k];
  if (!d || v.length < 2 || new Set(v).size < 2) return null;
  return d === "high" ? Math.max(...v) : Math.min(...v);
}
export { totalReturn, yearsBetween };
