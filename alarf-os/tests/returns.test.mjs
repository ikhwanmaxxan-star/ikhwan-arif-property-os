// The Phase 01 scenarios: how profit, returns and cash read at every stage of a project.
import test from "node:test";
import assert from "node:assert/strict";
import { POLICY, money, recordedProfit, totals } from "../src/lib/calc.ts";
import { INTEREST, LEDGERS, book, loans } from "../src/lib/finance.ts";
import { duplicates, pairKey, sharedLedger } from "../src/lib/duplicates.ts";
import { complete, counts, filePaths } from "../src/lib/full-backup.ts";
import { goal } from "../src/lib/goal.ts";
import { months, position } from "../src/lib/returns.ts";

const p = (o = {}) => ({ no: 1, name: "Rumah Contoh", area: null, status: "Untuk Dijual", deal_price: 200000, target_price: 300000, sale_price: null, spent: 40000, advance: 0, reno_budget: null, reno_spent: 0, agent_fee: null, agent_spent: 0, snp_fee: null, mutual_fee: null, legal_spent: 0, done_costs: [], closed_on: null, archived_at: null, agreement_signed: null, poa_signed: null, ready_date: null, listed_date: null, deal_date: "2026-01-01", sold_date: null, paid_date: null, first_spent: "2026-01-10", received: 0, receipts: 0, owner_settled: 0, finance_spent: 0, holding_spent: 0, marketing_spent: 0, ...o });
const sold = (o = {}) => p({ status: "Terjual", sale_price: 300000, sold_date: "2026-04-01", ...o }), paid = (o = {}) => sold({ paid_date: "2026-07-01", ...o });
const at = (x, now = "2026-08-01") => position(x, now), near = (a, b, d = 0.01) => assert.ok(Math.abs(a - b) <= d, `${a} is not ${b}`);

test("acceptance: net 200,000, costs 40,000, sale 300,000, six months", () => {
  const x = at(paid());
  assert.equal(x.profit, 60000); assert.equal(x.returnOnCapital, 150); assert.equal(x.returnOnCost, 25); assert.equal(x.margin, 20);
  assert.equal(x.months, 6); assert.equal(x.perMonth, 10000); assert.equal(x.days, 181); near(x.annualised, 302.49); assert.equal(x.roi, x.returnOnCapital); assert.equal(POLICY.yearDays, 365);
});
test("calendar months: whole months first, then a share of the next", () => {
  assert.equal(months("2026-01-01", "2026-07-01"), 6); assert.equal(months("2026-01-31", "2026-02-28"), 1); assert.equal(months("2026-01-31", "2026-03-31"), 2); assert.equal(months("2026-01-01", "2027-01-01"), 12);
  near(months("2026-01-01", "2026-01-16"), 15 / 31, 1e-9); near(months("2026-11-15", "2027-01-01"), 1 + 17 / 31, 1e-9);
});
test("loss-making and break-even projects", () => {
  const loss = at(paid({ sale_price: 220000 })); assert.equal(loss.profit, -20000); assert.equal(loss.returnOnCapital, -50); near(loss.returnOnCost, -8.33); near(loss.margin, -9.09); assert.ok(loss.annualised < 0); assert.ok(loss.perMonth < 0);
  const even = at(paid({ sale_price: 240000 })); assert.equal(even.profit, 0); assert.equal(even.returnOnCapital, 0); assert.equal(even.margin, 0); assert.equal(even.perMonth, 0); assert.equal(even.totalCost, 240000);
});
test("money paid early to the owner is capital once and cost once", () => {
  const x = at(paid({ spent: 50000, advance: 10000 }));
  assert.equal(x.profit, 60000); assert.equal(x.totalCost, 240000); assert.equal(x.capital, 50000); assert.equal(x.returnOnCapital, 120); assert.equal(x.returnOnCost, 25); assert.equal(x.ownerDue, 190000);
});
test("the owner paid in parts out of the sale is never Al-Arf capital or a cost", () => {
  const x = at(paid({ spent: 50000, advance: 10000, owner_settled: 100000 }));
  assert.equal(x.profit, 60000); assert.equal(x.capital, 50000); assert.equal(x.ownerDue, 90000); assert.equal(x.heldForOwner, 90000); assert.equal(x.ownCash, 60000); assert.equal(x.netCash, 150000);
  const all = at(paid({ spent: 50000, advance: 10000, owner_settled: 190000 })); assert.equal(all.ownerDue, 0); assert.equal(all.ownCash, 60000); assert.equal(all.netCash, 60000); assert.deepEqual(all.toClose, []);
});
test("zero capital has no return on capital, but the other figures stand", () => {
  const x = at(paid({ spent: 0, first_spent: null })); assert.equal(x.returnOnCapital, null); assert.equal(x.annualised, null); assert.equal(x.cashOnCash, null); assert.equal(x.returnOnCost, 50); near(x.margin, 33.33); near(x.perMonth, 16666.67);
});
test("a missing selling price is unknown, never zero", () => {
  const x = at(p({ target_price: null })); for (const k of ["price", "profit", "returnOnCapital", "returnOnCost", "margin", "annualised", "perMonth"]) assert.equal(x[k], null, k); assert.equal(x.totalCost, 240000);
});
test("an unsold project is a projection, with paid and needed capital kept apart", () => {
  const x = at(p({ spent: 20000, reno_spent: 20000, reno_budget: 30000, agent_fee: 6000, snp_fee: 4000 }));
  assert.equal(x.stage, "projected"); assert.equal(x.capital, 20000); assert.equal(x.outstanding, 20000); assert.equal(x.capitalNeeded, 40000); assert.equal(x.profit, 60000); assert.equal(x.returnOnCapital, 150);
  assert.equal(x.received, 0); assert.equal(x.annualised, null); assert.equal(x.perMonth, null); assert.equal(x.cashOnCash, null); assert.deepEqual(x.missing, []); assert.deepEqual(at(p()).missing, ["renovation", "agent fees", "lawyer fees"]);
});
test("selling does not raise the profit while costs are still to be paid", () => {
  const plan = { spent: 30000, reno_spent: 30000, reno_budget: 30000, agent_fee: 6000, snp_fee: 4000 }, before = at(p(plan)), after = at(sold(plan));
  assert.equal(before.profit, 60000); assert.equal(after.profit, 60000); assert.equal(after.outstanding, 10000); assert.equal(after.stage, "booked");
  const agentPaid = at(sold({ ...plan, spent: 36000, agent_spent: 6000 })); assert.equal(agentPaid.profit, 60000); assert.equal(agentPaid.outstanding, 4000);
  const cheaper = at(sold({ ...plan, spent: 35000, agent_spent: 5000, done_costs: ["agent"] })); assert.equal(cheaper.profit, 61000); assert.equal(cheaper.variance, -1000);
  assert.equal(recordedProfit(sold(plan)), 70000); // the tax estimate keeps to recorded costs, as before
});
test("sold, waiting for the money: booked, and none of it is cash", () => {
  const x = at(sold({ sold_date: "2026-04-01" }), "2026-07-01"); assert.equal(x.stage, "booked"); assert.equal(x.received, 0); assert.equal(x.toCome, 300000); assert.equal(x.ownCash, -40000); assert.equal(x.cashOnCash, null); assert.equal(x.soFar, true); assert.equal(x.months, 6); assert.equal(x.toClose.length, 2);
  const t = totals([sold()]); assert.equal(t.received, 0); assert.equal(t.pending, 60000); assert.equal(t.active, 40000);
});
test("part of the sale money: the owner's share comes first", () => {
  const x = at(sold({ received: 30000, receipts: 1 })); assert.equal(x.stage, "booked"); assert.equal(x.received, 30000); assert.equal(x.toCome, 270000); assert.equal(x.heldForOwner, 30000); assert.equal(x.ownCash, -40000); assert.equal(x.cashOnCash, -100);
  const y = at(sold({ received: 250000, receipts: 2, owner_settled: 200000 })); assert.equal(y.ownCash, 10000); assert.equal(y.cashOnCash, 25); assert.equal(y.profit, 60000);
  const old = at(paid()); assert.equal(old.received, 300000); assert.equal(old.toCome, 0); // projects paid before payments were recorded one by one
});
test("closing drops what will never be paid and makes the profit final", () => {
  const x = at(paid({ agent_fee: 6000, owner_settled: 200000 })); assert.equal(x.stage, "received"); assert.equal(x.profit, 54000); assert.equal(x.toClose.length, 1);
  const c = at(paid({ agent_fee: 6000, owner_settled: 200000, closed_on: "2026-07-20" })); assert.equal(c.stage, "closed"); assert.equal(c.profit, 60000); assert.equal(c.outstanding, 0); assert.deepEqual(c.toClose, []); assert.equal(c.recoveryDays, 172);
});
test("an archived project leaves the working figures and stays in the history", () => {
  const list = [paid(), p({ archived_at: "2026-09-01", no: 2 })], t = totals(list); assert.equal(t.open, 0); assert.equal(t.profit, 60000); assert.equal(t.active, 40000);
  assert.equal(totals([paid({ archived_at: "2026-09-01" })]).profit, 60000);
  const g = goal([paid({ archived_at: "2026-09-01" }), p({ archived_at: "2026-09-01" })], 2026, 100000, "2026-10-01"); assert.equal(g.total, 60000); assert.equal(g.ahead, 0);
});
test("holding cost per day and money kept to the sen", () => {
  assert.equal(at(p({ holding_spent: 300, finance_spent: 700, spent: 1000 }), "2026-04-11").holdingPerDay, 10);
  assert.equal(money(sold({ deal_price: 0.1, spent: 0.2, sale_price: 0.3 })).profit, 0); assert.equal(at(paid({ deal_price: 0.1, spent: 0.2, sale_price: 0.3 })).returnOnCost, 0);
});

const cost = (o = {}) => ({ id: "a1", project_id: "h1", category: "Komisen ejen", amount: 6000, spent_on: "2026-05-01", paid_to: "Ejen A", refund: false, voided_at: null, ...o });
const entry = (o = {}) => ({ id: "b1", ledger: "Commission", amount: 6000, on_date: "2026-05-05", tax: "full", party: null, account: "Bank", voided_at: null, ...o });
const twice = (c, e, seen = []) => duplicates(c, e, new Set(seen), () => 1);
test("one cost recorded in a project and in Finance is pointed out", () => {
  for (const [category, name] of [["Komisen ejen", "Commission"], ["Faedah loan", INTEREST], ["Pengiklanan", "Advertisement & promotion"], ["Guaman", "Legal & professional fees"], ["Cukai", "Income tax or CP204 instalment"], ["Duti setem", "Stamp duty"], ["Renovasi", "Office upkeep & maintenance"]]) {
    assert.ok(LEDGERS.some(([, l]) => l.some((x) => x.name === name)), name); assert.equal(twice([cost({ category })], [entry({ ledger: name })]).length, 1, name); assert.ok(sharedLedger(name));
  }
  assert.equal(twice([cost({ category: "Lain-lain" })], [entry({ ledger: "Zakat", party: " ejen  a " })]).length, 1);
  assert.equal(twice([cost(), cost({ id: "a2" })], []).length, 1); assert.equal(twice([], [entry(), entry({ id: "b2" })]).length, 1);
});
test("different costs, cancelled ones, refunds and reviewed pairs are left alone", () => {
  for (const [c, e] of [[{}, { amount: 6000.01 }], [{}, { on_date: "2026-05-16" }], [{}, { ledger: "Zakat" }], [{ voided_at: "x" }, {}], [{}, { voided_at: "x" }], [{ refund: true }, {}], [{}, { tax: null }]]) assert.equal(twice([cost(c)], [entry(e)]).length, 0, JSON.stringify([c, e]));
  assert.equal(twice([cost()], [entry()], [pairKey("b1", "a1")]).length, 0); assert.equal(twice([cost(), cost({ id: "a2", project_id: "h2" })], []).length, 0);
  assert.equal(twice([cost(), cost({ id: "a2", spent_on: "2026-05-04" })], [entry()]).length, 1);
});
test("cancelled Finance entries stay listed and stop counting", () => {
  const b = book([entry({ ledger: "Bank charges", amount: 10 }), entry({ id: "b2", ledger: "Bank charges", amount: 99, voided_at: "x" })], [], [], 2026, 1); assert.equal(b.out, 10); assert.equal(b.deduct, 10); assert.equal(b.list.length, 2);
  assert.equal(loans([entry({ ledger: "Loan received", tax: null, party: "Bank A", voided_at: "x" })]).length, 0);
});
test("tax still counts a house in the year it was booked, on recorded costs", () => {
  const b = book([], [sold({ agent_fee: 6000, sold_date: "2026-12-31", paid_date: "2027-03-01" })], [], 2026, 1); assert.equal(b.profit, 60000); assert.equal(b.expected, 6000); assert.equal(book([], [sold({ paid_date: "2027-03-01" })], [], 2027, 1).profit, 0);
});
test("a full backup lists every file once and is refused when one is missing", () => {
  const t = { settings: [{ logo_path: "u/logo/a.png" }], expenses: [{ receipt_path: "u/p/r.pdf" }, { receipt_path: null }], media: [{ path: "u/p/v.mp4" }, { path: "u/p/r.pdf" }] };
  assert.deepEqual(filePaths(t), ["u/logo/a.png", "u/p/r.pdf", "u/p/v.mp4"]); assert.equal(filePaths(t, false).length, 2); assert.deepEqual(counts(t), { settings: 1, expenses: 2, media: 2 }); assert.equal(complete({ missing: ["x"] }), false);
});
