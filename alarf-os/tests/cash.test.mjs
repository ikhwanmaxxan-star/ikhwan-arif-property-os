import assert from "node:assert/strict";
import { test } from "node:test";
import { RULES, SIM, addMonths, alerts, balances, cashNow, events, heldForOwners, isOpen, moves, nextOn, noSales, outlook, past, periods, plus, readRules, recorded, running, runway, simulate } from "../src/lib/cash.ts";

const NOW = "2027-01-10";
const house = (o = {}) => ({ id: "p", no: 1, name: "Contoh", status: "Reno", deal_price: 200000, target_price: 300000, sale_price: null, spent: 30000, advance: 5000, reno_budget: 40000, reno_spent: 20000, agent_fee: 6000, agent_spent: 0, snp_fee: 0, mutual_fee: 0, legal_spent: 0, finance_spent: 0, holding_spent: 0, marketing_spent: 0, done_costs: [], closed_on: null, owner_settled: 0, received: 0, receipts: 0, deal_date: "2026-12-01", first_spent: "2026-12-02", agreement_signed: null, poa_signed: null, ready_date: null, listed_date: null, sold_date: null, spa_date: null, loan_date: null, paid_date: null, archived_at: null, ...o });
const check = (o = {}) => ({ id: "c", on_date: "2027-01-05", amount: 50000, notes: null, forecast: null, counted_at: "2027-01-05T04:00:00Z", ...o });
const plan = (o = {}) => ({ id: "x", kind: "other", flow: "out", title: "Rancang", amount: 1000, start_on: "2027-02-01", monthly: false, until: null, times_done: 0, certainty: "confirmed", project_id: null, party: null, notes: null, not_recorded: false, cancelled_at: null, created_at: "2027-01-01T00:00:00Z", ...o });
const entry = (o = {}) => ({ id: "e", on_date: "2027-01-06", ledger: "Bank charges", amount: 100, tax: "full", account: "Bank", party: null, created_at: "2027-01-06T01:00:00Z", voided_at: null, ...o });
const facts = (o = {}) => ({ projects: [], expenses: [], entries: [], sale: [], slips: [], staff: [], plans: [], checks: [check()], ...o, rules: readRules(o.rules) });
const total = (list, f = () => true) => Math.round(list.filter(f).reduce((n, e) => n + e.amount * 100, 0)) / 100;

test("cash now is the last balance plus what was recorded after it", () => {
  const f = facts({ entries: [entry(), entry({ on_date: "2027-01-04", amount: 7 }), entry({ on_date: "2027-01-05", amount: 20, created_at: "2027-01-05T03:00:00Z" }), entry({ on_date: "2027-01-05", amount: 30, created_at: "2027-01-05T05:00:00Z" }), entry({ amount: 40, account: "Director" }), entry({ amount: 50, voided_at: "x" }), entry({ amount: 60, on_date: "2027-01-11" }), entry({ ledger: "Commission income", amount: 1000 })],
    expenses: [{ amount: 500, spent_on: "2027-01-07", refund: false, category: "Renovasi", project_id: "p", created_at: "2027-01-07T00:00:00Z" }, { amount: 50, spent_on: "2027-01-07", refund: true, category: "Renovasi", project_id: "p", created_at: "2027-01-07T00:00:00Z" }],
    sale: [{ project_id: "p", kind: "in", on_date: "2027-01-08", amount: 3000, voided_at: null, created_at: "2027-01-08T00:00:00Z" }, { project_id: "p", kind: "owner", on_date: "2027-01-08", amount: 200, voided_at: null, created_at: "2027-01-08T00:00:00Z" }] });
  assert.equal(cashNow(f, NOW).amount, 50000 - 100 - 30 + 1000 - 500 + 50 + 3000 - 200); assert.equal(cashNow(facts({ checks: [] }), NOW), null);
});
test("dates a month apart keep their day", () => { assert.deepEqual([1, 2, 13].map((n) => addMonths("2027-01-31", n)), ["2027-02-28", "2027-03-31", "2028-02-29"]); assert.equal(nextOn(plan({ start_on: "2027-01-31", monthly: true, times_done: 2 })), "2027-03-31"); assert.equal(isOpen(plan({ times_done: 1 })), false); assert.equal(isOpen(plan({ monthly: true, until: "2027-03-31", times_done: 2 })), false); });

test("an unsold house: budget left, then the sale with the owner's share and fees on the same day", () => {
  const e = events(facts({ projects: [house()] }), NOW), sale = e.filter((x) => x.sale);
  assert.equal(total(e, (x) => x.type === "reno"), -20000); assert.ok(e.filter((x) => x.type === "reno").every((x) => x.on > NOW && x.on <= "2027-03-01"));
  assert.deepEqual(sale.map((x) => x.amount), [-195000, -6000, 300000]); assert.equal(new Set(sale.map((x) => x.on)).size, 1); assert.equal(sale[0].on, plus("2027-03-01", 210));
  assert.equal(total(e), 79000); // 300,000 - 200,000 net - 40,000 reno - 6,000 agent + 20,000 reno and 5,000 advance already paid.
  assert.deepEqual(events(facts({ projects: [house({ target_price: null })] }), NOW).map((x) => x.type).filter((t) => t !== "reno"), []); assert.deepEqual(events(facts({ projects: [house({ archived_at: "x" })] }), NOW), []);
});
test("a sold house: what is left to receive, late money, and the owner's share once paid", () => {
  const sold = (o) => house({ status: "Terjual", sale_price: 300000, sold_date: "2026-12-20", reno_spent: 40000, ...o });
  const wait = events(facts({ projects: [sold({ received: 30000, receipts: 1, loan_date: "2027-01-02" })] }), NOW); assert.equal(total(wait, (x) => x.type === "sale"), 270000); assert.equal(wait.find((x) => x.type === "sale").certainty, "confirmed");
  const late = events(facts({ projects: [sold({ sold_date: "2026-06-01" })] }), NOW).find((x) => x.type === "sale"); assert.deepEqual([late.certainty, late.on, late.was], ["overdue", "2027-02-09", "2026-09-29"]);
  const paid = sold({ received: 300000, receipts: 1, paid_date: "2027-01-05" }), p = events(facts({ projects: [paid] }), NOW); assert.equal(total(p, (x) => x.type === "owner"), -195000); assert.equal(total(p, (x) => x.type === "sale"), 0); assert.equal(heldForOwners([paid], NOW), 195000);
  assert.deepEqual(events(facts({ projects: [sold({ closed_on: "2027-01-06" })] }), NOW), []);
  assert.equal(events(facts({ projects: [house()], rules: { dates: { p: "2027-05-01" } } }), NOW).find((x) => x.type === "sale").on, "2027-05-01");
});
test("a plan for a house replaces the same amount of its estimate", () => {
  const base = total(events(facts({ projects: [house()] }), NOW));
  for (const o of [{ kind: "cost", amount: 8000 }, { kind: "cost", amount: 1000, monthly: true, until: "2027-04-01" }, { kind: "owner", amount: 10000 }, { kind: "sale", flow: "in", amount: 30000 }]) assert.equal(total(events(facts({ projects: [house()], plans: [plan({ project_id: "p", ...o })] }), NOW)), base, o.kind);
});
test("a plan that is already recorded is left out, once, until the owner says otherwise", () => {
  const paid = entry({ on_date: "2027-01-08", amount: 1000, created_at: "2027-01-08T00:00:00Z" }), a = plan({ start_on: "2027-01-09" }), b = plan({ id: "y", start_on: "2027-01-12" });
  assert.deepEqual([...recorded(facts({ entries: [paid], plans: [a, b] }), NOW).keys()], ["x"]); assert.equal(events(facts({ entries: [paid], plans: [a] }), NOW).length, 0); assert.equal(events(facts({ entries: [paid], plans: [{ ...a, not_recorded: true }] }), NOW)[0].certainty, "overdue");
  assert.equal(recorded(facts({ entries: [entry({ ...paid, amount: 999 })], plans: [a] }), NOW).size, 0); assert.equal(events(facts({ plans: [plan({ cancelled_at: "x" }), plan({ times_done: 1 })] }), NOW).length, 0);
});
test("loans, salaries and running costs repeat without counting a plan twice", () => {
  const loan = [entry({ ledger: "Loan received", party: "Bank A", amount: 5000, on_date: "2026-11-01" }), entry({ ledger: "Loan repayment", party: "bank a", amount: 2000, on_date: "2026-12-20" }), entry({ ledger: "Loan interest or profit", party: "Bank A", amount: 50, on_date: "2026-12-20" })];
  assert.deepEqual(events(facts({ entries: loan, rules: { overhead: 0 } }), NOW).map((e) => [e.on, e.amount]), [["2027-01-20", -2050], ["2027-02-20", -1050]]);
  assert.equal(total(events(facts({ entries: loan, plans: [plan({ kind: "loan", party: "BANK A", amount: 700 })], rules: { overhead: 0 } }), NOW)), -700);
  const slip = { staff_id: "s", name: "Ana", month: "2026-12-01", paid_on: "2026-12-31", net: 1800, deductions: [{ label: "EPF (KWSP)", amount: 200 }, { label: "Pendahuluan", amount: 99 }], employer: [{ label: "Employer EPF", amount: 260 }], voided_at: null, created_at: "2026-12-31T00:00:00Z" }, staff = [{ id: "s", name: "Ana", basic: 2000, active: true }];
  const pay = events(facts({ slips: [slip], staff }), NOW); assert.deepEqual(pay.slice(0, 4).map((e) => [e.on, e.amount]), [["2027-01-15", -460], ["2027-01-31", -1800], ["2027-02-15", -460], ["2027-02-28", -1800]]);
  assert.deepEqual(events(facts({ staff }), NOW).slice(0, 2).map((e) => [e.on, e.amount]), [["2027-01-31", -2000], ["2027-02-28", -2000]]);
  assert.equal(moves(facts({ slips: [slip] })).reduce((n, m) => n + m.amount, 0), -2260);
  const f = facts({ entries: [entry({ on_date: "2026-12-05", amount: 900 }), entry({ on_date: "2026-10-01", amount: 600 }), entry({ on_date: "2026-09-30", amount: 9999 }), entry({ amount: 9999 })] }); assert.equal(running(f, NOW), 500);
  assert.equal(events({ ...f, plans: [plan({ monthly: true, amount: 400 })] }, NOW).find((e) => e.type === "running" && e.on === "2027-02-28").amount, -100);
});

test("every period opens where the last one closed, and agrees with the daily balance", () => {
  const e = events(facts({ projects: [house()], plans: [plan({ monthly: true, amount: 123.45 })] }), NOW), b = balances(50000, e, NOW);
  for (const by of ["day", "week", "month"]) { const p = periods(50000, e, NOW, by); assert.equal(p[0].open, 50000); p.forEach((x, i) => { if (i) assert.equal(x.open, p[i - 1].close); const n = Math.round((Date.parse(x.to) - Date.parse(NOW)) / 864e5); if (n <= 365) assert.equal(x.close, b[n]); }); }
  assert.deepEqual([periods(0, [], NOW, "week").length, periods(0, [], NOW, "month").length], [13, 12]);
});
test("the lowest point, a shortage, the reserve and the room to buy", () => {
  const e = [{ on: "2027-02-01", amount: -40000 }, { on: "2027-03-01", amount: 100000 }], o = outlook(balances(50000, e, NOW), 4000, NOW); assert.deepEqual([o.low, o.lowOn, o.shortOn, o.underOn, o.need, o.room], [10000, "2027-02-01", null, null, 0, 6000]);
  const s = outlook(balances(30000, e, NOW), 4000, NOW); assert.deepEqual([s.shortOn, s.need, s.room], ["2027-02-01", 14000, 0]);
  // Spending exactly the room leaves exactly the reserve.
  assert.equal(outlook(balances(50000 - o.room, e, NOW), 4000, NOW).low, 4000);
});
test("the what-if changes a copy only, and each lever moves the right money", () => {
  const e = events(facts({ projects: [house(), house({ id: "q", no: 2, status: "Terjual", sale_price: 280000, sold_date: "2026-12-20", reno_spent: 40000 })] }), NOW), before = JSON.stringify(e), run = (o) => simulate(e, { ...SIM, ...o }, NOW), base = total(e);
  assert.equal(total(run({})), base); assert.equal(total(run({ price: 10 })), base - 30000); assert.ok(Math.abs(total(run({ reno: 25 })) - base + 5000) < 0.05); assert.equal(total(run({ loan: 10000, instalment: 500 })), base + 4000); assert.equal(total(run({ withdraw: 700, overhead: 10 })), base - 820);
  assert.equal(total(run({ houses: 2, capital: 50000, profit: 40000 })), base + 80000); const on = (l, h) => l.find((x) => x.type === "sale" && x.house === h).on;
  assert.deepEqual([on(run({ sell: 60 }), "p"), on(run({ sell: 60 }), "q")], [plus(on(e, "p"), 60), on(e, "q")]); assert.equal(on(run({ money: 30 }), "q"), plus(on(e, "q"), 30)); assert.equal(JSON.stringify(e), before);
  assert.ok(noSales(e).every((x) => x.house !== "p" || x.type === "reno")); assert.ok(noSales(e).some((x) => x.house === "q" && x.type === "sale"));
});
test("runway, warnings, and a balance beside what was forecast", () => {
  assert.equal(runway(1000, events(facts({ plans: [plan({ amount: 1500 })] }), NOW), NOW), 22); assert.equal(runway(2000, [], NOW), null);
  // Money received and owed to an owner must be paid; an owner's share of a sale still to come waits for it.
  assert.equal(runway(1000, [{ on: "2027-01-17", amount: -5000, type: "owner", sale: true, house: "a" }, { on: "2027-01-12", amount: -9000, type: "owner", sale: true, house: "b" }, { on: "2027-01-12", amount: 9999, type: "sale", sale: true, house: "b" }], NOW), 7);
  const twice = alerts(cashNow(facts(), NOW), ["2026-11-01", "2026-12-01"].map((was) => ({ on: NOW, was, amount: -5, name: "Bank", certainty: "overdue", type: "loan", href: "" })), 0, RULES, NOW); assert.deepEqual([twice.length, twice[0].note, twice[0].on], [1, "2 times, the first was due", "2026-11-01"]);
  const f = facts({ checks: [check({ on_date: "2026-12-20" })], plans: [plan({ amount: 60000, start_on: "2027-01-20" }), plan({ id: "z", flow: "in", start_on: "2027-01-02", amount: 5 })] }), t = alerts(cashNow(f, NOW), events(f, NOW), 10, RULES, NOW).map((a) => a.title);
  for (const x of [/run out/, /belongs to an owner/, /Not received yet/, /Large payment/, /next 90 days/, /out of date/]) assert.ok(t.some((y) => x.test(y)), String(x));
  assert.deepEqual(alerts(cashNow(facts(), NOW), [], 0, RULES, NOW), []);
  const [last, first] = past(facts({ checks: [check({ forecast: [50000, 49000, 48000] }), check({ id: "d", on_date: "2027-01-07", amount: 47500, counted_at: "2027-01-07T09:00:00Z" })], entries: [entry()] })); assert.deepEqual([last.records, last.gap, last.said, last.off, first.records], [49900, -2400, 48000, -500, null]);
});
