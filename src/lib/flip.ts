/** Estimated profit from buying, improving and selling one property. Rates are for a Malaysian citizen buying in their own name. */
export type FlipCosts = {
  renovation: number; months: number; margin: number; rate: number; monthly: number; other: number; commission: number; tax: number;
};
export const FLIP_DEFAULTS: FlipCosts = { renovation: 40_000, months: 9, margin: 90, rate: 4.5, monthly: 400, other: 3_000, commission: 3, tax: 8 };
export const FLIP_FIELDS: { key: keyof FlipCosts; label: string; unit: "RM" | "%" | "months"; max: number; hint?: string }[] = [
  { key: "renovation", label: "Renovation", unit: "RM", max: 5_000_000 }, { key: "months", label: "Months until sold", unit: "months", max: 120, hint: "Sets the interest and the gains tax" },
  { key: "margin", label: "Loan margin", unit: "%", max: 100 }, { key: "rate", label: "Loan interest a year", unit: "%", max: 20 },
  { key: "monthly", label: "Upkeep a month", unit: "RM", max: 100_000, hint: "Maintenance, utilities, assessment" }, { key: "other", label: "Valuation and other fees", unit: "RM", max: 1_000_000 },
  { key: "commission", label: "Selling agent's fee", unit: "%", max: 10 }, { key: "tax", label: "Service tax on fees", unit: "%", max: 20 },
];

const tiers = (v: number, steps: [number, number][]) => { let left = v, sum = 0; for (const [width, pct] of steps) { const part = Math.min(left, width); sum += (part * pct) / 100; left -= part; if (left <= 0) break; } return sum; };
/** Stamp duty on the transfer. */
export const transferDuty = (price: number) => tiers(price, [[100_000, 1], [400_000, 2], [500_000, 3], [Infinity, 4]]);
/** The maximum scale fee of the Solicitors' Remuneration Order 2023. */
export const legalFee = (v: number) => (v > 0 ? Math.max(500, tiers(v, [[500_000, 1.25], [Infinity, 1]])) : 0);
/** Real property gains tax for a citizen: a loss pays nothing, and RM10,000 or 10% of the gain is exempt. */
export function gainsTax(gain: number, months: number) {
  if (gain <= 0) return 0;
  const pct = months <= 36 ? 30 : months <= 48 ? 20 : months <= 60 ? 15 : 0;
  return (Math.max(0, gain - Math.max(10_000, gain * 0.1)) * pct) / 100;
}

export function flip(buy: number, sell: number, c: FlipCosts) {
  const loan = (buy * c.margin) / 100, sst = 1 + c.tax / 100;
  const duty = transferDuty(buy), loanDuty = loan * 0.005, legal = (legalFee(buy) + legalFee(loan)) * sst, sellLegal = legalFee(sell) * sst, fee = ((sell * c.commission) / 100) * sst;
  const interest = (loan * c.rate * c.months) / 1200, upkeep = c.monthly * c.months;
  const tax = gainsTax(sell - buy - duty - legalFee(buy) * sst - c.renovation - fee - sellLegal, c.months);
  const lines: [string, number][] = [["Stamp duty on the transfer", duty], ["Stamp duty on the loan", loanDuty], ["Legal fees when buying", legal], ["Valuation and other fees", c.other], ["Renovation", c.renovation],
    ["Loan interest", interest], ["Upkeep", upkeep], ["Selling agent's fee", fee], ["Legal fees when selling", sellLegal], ["Real property gains tax", tax]];
  const costs = lines.reduce((n, [, v]) => n + v, 0), profit = sell - buy - costs;
  const cash = buy - loan + duty + loanDuty + legal + c.other + c.renovation + interest + upkeep;
  return { lines, costs, profit, cash, onCash: cash > 0 ? (profit / cash) * 100 : null };
}

export function readCosts(saved: unknown, profile?: { loan_margin: number; loan_interest_rate: number }): FlipCosts {
  const base = { ...FLIP_DEFAULTS, ...(profile ? { margin: Number(profile.loan_margin), rate: Number(profile.loan_interest_rate) } : {}) };
  const s = (saved ?? {}) as Record<string, unknown>;
  return Object.fromEntries(FLIP_FIELDS.map((f) => { const v = s[f.key]; return [f.key, typeof v === "number" && v >= 0 && v <= f.max ? v : base[f.key]]; })) as FlipCosts;
}
