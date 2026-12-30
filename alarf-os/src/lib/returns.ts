/** Every figure about where a project stands: returns, cash and how final the profit is. It builds on money(), so there is one profit in the whole app. */
import { POLICY, dayNo, costLines, money, sen, today, type Money } from "./calc.ts";

export type Position = Money & {
  deal_date: string | null; agreement_signed: string | null; poa_signed: string | null; first_spent: string | null; paid_date: string | null; closed_on: string | null;
  received: number; receipts: number; finance_spent: number; holding_spent: number; marketing_spent: number;
};
/** projected: not sold. booked: sold, money still to come. received: paid in full. closed: nothing left to pay or receive, and locked. */
export type Stage = "projected" | "booked" | "received" | "closed";
export const PROFIT_NAME: Record<Stage, string> = { projected: "Projected profit", booked: "Booked profit", received: "Profit, paid in full", closed: "Final profit" };

/** Whole calendar months, then the days left over as a share of the month they fall in. 1 January to 1 July is exactly 6. */
export function months(from: string, to: string) {
  const [y, m, d] = from.split("-").map(Number), last = (k: number) => new Date(Date.UTC(y, m + k, 0)).getUTCDate();
  const at = (k: number) => Date.UTC(y, m - 1 + k, Math.min(d, last(k))) / 864e5, end = dayNo(to);
  let n = 0; while (at(n + 1) <= end) n++;
  return n + (end - at(n)) / (at(n + 1) - at(n));
}
const part = (a: number | null, b: number) => (a === null || b <= 0 ? null : (a * 100) / b);

export function position(p: Position, now = today()) {
  const m = money(p), sold = p.status === "Terjual", settled = p.owner_settled ?? 0;
  // The date the money arrived stands for the whole price when no payment was recorded one by one.
  const received = !sold ? 0 : p.receipts > 0 ? p.received : p.paid_date ? p.sale_price ?? 0 : 0;
  const paid = sold && p.paid_date !== null && received >= (p.sale_price ?? 0);
  const stage: Stage = !sold ? "projected" : p.closed_on ? "closed" : paid ? "received" : "booked";
  // Money that arrived but belongs to the owner is not Al-Arf's to use.
  const heldForOwner = sen(Math.min(m.ownerDue, Math.max(0, received - settled))), netCash = sen(received - settled - m.capital), ownCash = sen(netCash - heldForOwner);

  const start = [p.deal_date, p.agreement_signed, p.poa_signed, p.first_spent].filter((d) => d !== null).sort()[0] ?? null;
  const end = paid ? p.paid_date! : sold ? now : null, days = start && end && end > start ? dayNo(end) - dayNo(start) : null, running = start && now > start ? dayNo(end ?? now) - dayNo(start) : null;
  const span = days === null ? null : months(start!, end!), holding = sen(p.holding_spent + p.finance_spent);
  const lines = costLines(p).map((x) => ({ ...x, final: sen(x.paid + x.left), over: sen(x.paid + x.left - x.plan) }));
  const missing = [p.reno_budget === null && !p.reno_spent && "renovation", p.agent_fee === null && !p.agent_spent && "agent fees", p.snp_fee === null && p.mutual_fee === null && !p.legal_spent && "lawyer fees"].filter((x) => x !== false);

  return {
    ...m, stage, paid, received, toCome: sold ? sen(Math.max(0, (p.sale_price ?? 0) - received)) : 0, settled, heldForOwner, netCash, ownCash,
    totalCost: m.floor, capitalNeeded: sen(m.capital + m.outstanding),
    returnOnCapital: m.roi, returnOnCost: part(m.profit, m.floor), margin: m.price === null ? null : part(m.profit, m.price),
    start, end, days, months: span, soFar: sold && !paid,
    annualised: m.roi === null || !days ? null : (m.roi * POLICY.yearDays) / days, perMonth: m.profit === null || !span ? null : sen(m.profit / span),
    cashOnCash: received > 0 ? part(ownCash, m.capital) : null,
    /** Days since the project started, up to the money arriving or today. */
    held: running,
    holding, holdingPerDay: holding > 0 && running ? sen(holding / running) : null,
    recoveryDays: paid && p.first_spent && p.paid_date! >= p.first_spent ? dayNo(p.paid_date!) - dayNo(p.first_spent) : null,
    lines, variance: lines.length ? sen(lines.reduce((n, x) => n + x.over, 0)) : null, missing,
    /** What still stands between this project and its final profit. */
    toClose: !sold || p.closed_on ? [] : [!paid && "Mark the sale money as received in full", m.ownerDue > 0 && "Pay the owner the rest of the net price, and record it", m.outstanding > 0 && "Pay the outstanding costs, or mark them as finished"].filter((x) => x !== false),
  };
}
