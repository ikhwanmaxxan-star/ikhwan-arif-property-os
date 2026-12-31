import { money } from "./calc.ts";

/** Figures for a house before any agreement is signed. `buffer` is a share of the renovation kept for surprises. */
export type Deal = { sale: number; reno: number; buffer: number; agent: number; snp: number; mutual: number; want: number; mode: "rm" | "roi" };

/** The highest net price that still leaves the profit wanted, and what any other net price would leave. Uses the same sums as a project, so nothing changes when the deal becomes one. */
export function deal(d: Deal) {
  const extra = Math.round(d.reno * d.buffer) / 100, reno = d.reno + extra;
  const at = (net: number, sale = d.sale) => money({ status: "Deal", deal_price: net, target_price: sale, sale_price: null, spent: 0, advance: 0, reno_budget: reno, reno_spent: 0, agent_fee: d.agent, agent_spent: 0, snp_fee: d.snp, mutual_fee: d.mutual, legal_spent: 0 });
  const spend = at(0).outstanding, want = d.mode === "roi" ? (spend * d.want) / 100 : d.want;
  // Whole ringgit, rounded down, so the profit is never short by a few sen.
  return { extra, reno, spend, want, max: Math.floor(d.sale - spend - want), at };
}

const KEYS = { deal_price: "bersih", target_price: "sasaran", reno_budget: "reno", agent_fee: "ejen", snp_fee: "snp", mutual_fee: "mutual" } as const;
export type Draft = Partial<Record<keyof typeof KEYS, number>>;
export const draftLink = (d: Draft) => `/projek/baru?${new URLSearchParams(Object.entries(KEYS).flatMap(([k, q]) => { const n = d[k as keyof Draft]; return n ? [[q, String(n)]] : []; }))}`;
/** Reads the figures back on the new project page. Anything that is not a sensible amount is ignored. */
export const readDraft = (q: Record<string, string | string[] | undefined>): Draft => Object.fromEntries(Object.entries(KEYS).flatMap(([k, name]) => { const v = q[name]; return typeof v === "string" && /^\d{1,9}(\.\d{1,2})?$/.test(v) && Number(v) > 0 ? [[k, Number(v)]] : []; }));
