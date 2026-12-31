import { money, type Money } from "./calc.ts";

type Row = Money & { name: string; no: number; sold_date: string | null; paid_date: string | null; archived_at?: string | null };
export type Goal = ReturnType<typeof goal>;

/** Profit booked in one year, month by month, against the target for that year. A sale counts in the month the buyer booked, as the time to sell does. */
export function goal(list: Row[], year: number, target: number | null, now: string) {
  const sum = (a: number[]) => Math.round(a.reduce((n, v) => n + v, 0) * 100) / 100, thisYear = Number(now.slice(0, 4));
  const sold = list.filter((p) => p.status === "Terjual" && p.sold_date).map((p) => ({ no: p.no, name: p.name, on: p.sold_date!, paid: Boolean(p.paid_date), profit: money(p).profit ?? 0 })).sort((a, b) => a.on.localeCompare(b.on));
  const mine = sold.filter((p) => Number(p.on.slice(0, 4)) === year);
  const months = Array.from({ length: 12 }, (_, i) => { const homes = mine.filter((p) => Number(p.on.slice(5, 7)) === i + 1); return { homes, profit: sum(homes.map((p) => p.profit)) }; });
  const total = sum(mine.map((p) => p.profit)), left = target === null ? null : Math.max(0, sum([target, -total])), average = sold.length ? sum(sold.map((p) => p.profit)) / sold.length : 0;
  return {
    year, target, months, total, left, sold: mine.length, over: year < thisYear, average: Math.round(average), pending: sum(mine.filter((p) => !p.paid).map((p) => p.profit)),
    percent: target ? (total * 100) / target : null,
    /** Houses still to sell, judged by the average profit of every house sold so far. Unknown without a profit to judge by. */
    need: left && average > 0 ? Math.ceil(left / average) : null,
    /** What the unsold houses would add at their target prices. */
    ahead: sum(list.filter((p) => p.status !== "Terjual" && !p.archived_at).map((p) => money(p).profit ?? 0)), first: Math.min(thisYear, ...sold.map((p) => Number(p.on.slice(0, 4)))), last: thisYear + 1,
  };
}

/** Round axis marks that cover every value and always include zero. */
export function axis(values: number[]) {
  const hi = Math.max(0, ...values), lo = Math.min(0, ...values), span = hi - lo;
  if (!span) return [0];
  const p = 10 ** Math.floor(Math.log10(span / 3)), step = [1, 2, 5, 10].map((m) => m * p).find((x) => x >= span / 3)!;
  const from = Math.floor(lo / step), to = Math.ceil(hi / step);
  return Array.from({ length: to - from + 1 }, (_, i) => (from + i) * step);
}
export const short = (n: number) => { const a = Math.abs(n), t = a >= 1e6 ? `${+(a / 1e6).toFixed(1)}M` : a >= 1e3 ? `${+(a / 1e3).toFixed(1)}K` : `${+a.toFixed(0)}`; return `${n < 0 ? "−" : ""}${t}`; };
