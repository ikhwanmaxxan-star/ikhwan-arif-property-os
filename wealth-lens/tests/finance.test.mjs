import test from "node:test";
import assert from "node:assert/strict";
import * as F from "../src/lib/finance.ts";

const near = (a, b, e = 1e-9) => assert.ok(a !== null && Math.abs(a - b) <= e, `${a} is not ${b}`);
/** Weekday prices from a function of the day number since the start. */
function days(start, end, fn) {
  const out = [];
  for (let n = F.dayNum(start), i = 0; n <= F.dayNum(end); n++, i++) { const w = new Date(n * 864e5).getUTCDay(); if (w && w < 6) out.push({ d: F.fromDay(n), nav: fn(i) }); }
  return out;
}
const plan = (o = {}) => ({ strategy: "both", initial: 10000, recurring: 1000, freq: "monthly", stepUp: 0, start: "2010-01-04", end: "2020-01-03", charge: 0, basis: "nav", reinvest: true, ...o });
const flat = F.buildSeries(days("2009-12-01", "2020-12-31", () => 1));
const up = F.buildSeries(days("2009-12-01", "2020-12-31", (i) => Math.pow(1.08, i / 365.25)));
const down = F.buildSeries(days("2009-12-01", "2020-12-31", (i) => Math.pow(0.95, i / 365.25)));

test("months are clamped to the end of the month", () => {
  assert.equal(F.addMonths("2024-01-31", 1), "2024-02-29");
  assert.equal(F.addMonths("2023-01-31", 1), "2023-02-28");
  assert.equal(F.addMonths("2024-03-31", -1), "2024-02-29");
  assert.equal(F.addMonths("2024-01-15", -13), "2022-12-15");
});

test("CAGR: doubling in 10 years is 7.177%, and periods under a year are not annualised", () => {
  near(F.annualise(1, 10), 0.0717734625, 1e-9);
  near(F.annualise(-0.5, 5), -0.1294494, 1e-6);
  assert.equal(F.annualise(0.2, 0.5), null);
  near(F.cagr(up, "2010-01-04", "2020-01-03"), 0.08, 2e-4);
  assert.notEqual(F.totalReturn(up, "2010-01-04", "2020-01-03"), F.cagr(up, "2010-01-04", "2020-01-03"));
});

test("missing history gives null, never 0%", () => {
  assert.equal(F.trailing(up, "2020-12-31", 15), null);
  assert.equal(F.totalReturn(F.buildSeries([]), "2020-01-01", "2021-01-01"), null);
  assert.equal(F.volatility(F.buildSeries(days("2020-01-01", "2020-06-30", () => 1)), "2020-01-01", "2020-06-30"), null);
  assert.equal(F.trailing(flat, "2020-12-31", 5), 0);
  const gap = F.buildSeries([...days("2015-01-01", "2016-01-01", () => 1), ...days("2017-01-02", "2018-01-01", () => 1.1)]);
  assert.equal(F.totalReturn(gap, "2016-07-01", "2018-01-01"), null);
});

test("XIRR matches Excel's documented example and simple cases", () => {
  near(F.xirr([{ d: "2008-01-01", amount: -10000 }, { d: "2008-03-01", amount: 2750 }, { d: "2008-10-30", amount: 4250 }, { d: "2009-02-15", amount: 3250 }, { d: "2009-04-01", amount: 2750 }]), 0.373362535, 1e-8);
  near(F.xirr([{ d: "2021-01-01", amount: -100 }, { d: "2022-01-01", amount: 110 }]), 0.1, 1e-9);
  near(F.xirr([{ d: "2021-01-01", amount: -100 }, { d: "2022-01-01", amount: 60 }]), -0.4, 1e-9);
  near(F.xirr([{ d: "2021-01-01", amount: -100 }, { d: "2022-01-01", amount: 100 }]), 0, 1e-9);
  assert.equal(F.xirr([{ d: "2021-01-01", amount: -100 }]), null);
});

test("distributions and splits do not create or destroy wealth", () => {
  // 1.00 falls to 0.90 on a 0.10 payout, then a 1-for-2 split halves it.
  const s = F.buildSeries([{ d: "2020-01-01", nav: 1 }, { d: "2020-01-02", nav: 0.9 }, { d: "2020-01-03", nav: 0.45 }], [{ d: "2020-01-02", perUnit: 0.1 }], [{ d: "2020-01-03", ratio: 2 }]);
  near(s.tri[1], 1); near(s.tri[2], 1);
  // Both on one day: 1.00 pays 0.10 and splits 2:1, so NAV is 0.45.
  const both = F.buildSeries([{ d: "2020-01-01", nav: 1 }, { d: "2020-01-02", nav: 0.45 }], [{ d: "2020-01-02", perUnit: 0.1 }], [{ d: "2020-01-02", ratio: 2 }]);
  near(both.tri[1], 1);
  // An event dated on a weekend applies on the next priced day.
  const late = F.buildSeries([{ d: "2020-01-03", nav: 1 }, { d: "2020-01-06", nav: 0.9 }], [{ d: "2020-01-04", perUnit: 0.1 }]);
  near(late.tri[1], 1);
});

test("the simulator agrees with the fund's own total return for a lump sum", () => {
  const navs = days("2010-01-01", "2015-12-31", (i) => (1 + i / 3000) * (i >= 400 ? 0.93 : 1) * (i >= 900 ? 0.5 : 1));
  const s = F.buildSeries(navs, [{ d: navs.find((_, i) => i >= 286).d, perUnit: 0.07 }], [{ d: "2012-06-20", ratio: 2 }]);
  const r = F.simulate(s, plan({ strategy: "lump", start: "2010-01-04", end: "2015-12-30" }));
  near(r.value / 10000 - 1, r.fundTotal, 1e-9);
});

test("DCA: 10 years is 120 payments, zero return gives back exactly what went in", () => {
  const r = F.simulate(flat, plan());
  assert.equal(r.payments, 121);
  near(r.paid, 130000, 1e-6); near(r.value, 130000, 1e-6); near(r.profit, 0, 1e-6); near(r.xirr, 0, 1e-9);
  const dca = F.simulate(flat, plan({ strategy: "dca" }));
  assert.equal(dca.payments, 120); near(dca.paid, 120000, 1e-6);
});

test("DCA in a steady market earns the market's rate, and matches a hand-rolled sum", () => {
  const r = F.simulate(up, plan());
  near(r.xirr, 0.08, 3e-4);
  let units = 10000 / up.nav[F.onOrAfter(up, "2010-01-04")];
  for (let m = 0; m < 120; m++) units += 1000 / up.nav[F.onOrAfter(up, F.addMonths("2010-01-04", m))];
  near(r.value, units * up.nav[F.onOrBefore(up, "2020-01-03")], 1e-6);
});

test("falling markets give a loss and a negative XIRR", () => {
  const r = F.simulate(down, plan());
  assert.ok(r.profit < 0 && r.absolute < 0);
  near(r.xirr, -0.05, 3e-4);
  near(F.maxDrawdown(down, "2010-01-04", "2020-01-03"), Math.pow(0.95, 10) - 1, 1e-3);
});

test("sales charge on both bases, deducted once", () => {
  const nav = F.simulate(flat, plan({ strategy: "lump", charge: 5.5 }));
  near(nav.net, 10000 / 1.055, 1e-6); near(nav.charges, 10000 - 10000 / 1.055, 1e-6); near(nav.value, nav.net, 1e-6);
  const gross = F.simulate(flat, plan({ strategy: "lump", charge: 5.5, basis: "gross" }));
  near(gross.net, 9450, 1e-6); near(gross.charges, 550, 1e-6);
});

test("step-up, frequency and strategy", () => {
  near(F.simulate(flat, plan({ strategy: "dca", stepUp: 10, end: "2012-01-03" })).paid, 12000 + 13200, 1e-6);
  assert.equal(F.schedule(plan({ strategy: "dca", freq: "quarterly" })).length, 40);
  assert.equal(F.schedule(plan({ strategy: "dca", freq: "yearly" })).length, 10);
  assert.equal(F.schedule(plan({ strategy: "lump" })).length, 1);
});

test("distributions taken as cash are counted, not reinvested", () => {
  const navs = days("2010-01-01", "2013-01-31", (i) => (i >= 500 ? 0.9 : 1));
  const s = F.buildSeries(navs, [{ d: "2011-05-16", perUnit: 0.1 }]);
  const cash = F.simulate(s, plan({ strategy: "lump", start: "2010-01-04", end: "2013-01-30", reinvest: false }));
  near(cash.cash, 1000, 1e-6); near(cash.units, 10000, 1e-6); near(cash.value, 10000, 1e-6);
  const re = F.simulate(s, plan({ strategy: "lump", start: "2010-01-04", end: "2013-01-30" }));
  assert.ok(re.units > 10000 && re.cash === 0);
});

test("the simulator refuses when the history cannot support the plan", () => {
  assert.equal(F.simulate(F.buildSeries([]), plan()).reason, "no-data");
  assert.equal(F.simulate(up, plan({ start: "2005-01-03" })).reason, "starts-later");
  assert.equal(F.simulate(up, plan({ end: "2023-01-03" })).reason, "ends-earlier");
  assert.equal(F.simulate(up, plan({ start: "2021-06-01", end: "2022-01-03" })).reason, "ends-earlier");
  assert.equal(F.simulate(up, plan({ initial: 0, recurring: 0 })).reason, "no-money");
  assert.equal(F.simulate(up, plan({ start: "2015-01-01", end: "2014-01-01" })).reason, "bad-range");
  const gap = F.buildSeries([...days("2009-12-01", "2013-01-01", () => 1), ...days("2013-03-01", "2020-12-31", () => 1)]);
  assert.equal(F.simulate(gap, plan()).reason, "gap");
  const monthly = F.buildSeries(days("2009-12-01", "2020-12-31", () => 1).filter((x) => x.d.endsWith("-15")));
  assert.equal(F.simulate(monthly, plan()).ok, false);
});

test("calendar periods: full years chain to the total, partial ones are flagged", () => {
  const y = F.periodReturns(up, "year", "2010-06-30", "2020-06-30");
  assert.equal(y[0].partial, true); assert.equal(y.at(-1).partial, true);
  assert.equal(y.filter((x) => !x.partial).length, 9);
  near(y.reduce((a, x) => a * (1 + x.r), 1) - 1, F.totalReturn(up, "2010-06-30", "2020-06-30"), 1e-9);
  near(F.volatility(flat, "2010-01-04", "2020-01-03"), 0);
});

test("projection: effective yearly rate, zero rate, known annuity", () => {
  near(F.finalValue({ savings: 100, monthly: 0, stepUp: 0, rate: 6, months: 12 }).value, 106, 1e-9);
  near(F.finalValue({ savings: 1000, monthly: 100, stepUp: 0, rate: 0, months: 24 }).value, 3400, 1e-9);
  const i = F.monthlyRate(8), n = 360;
  near(F.finalValue({ savings: 0, monthly: 500, stepUp: 0, rate: 8, months: n }).value, 500 * ((Math.pow(1 + i, n) - 1) / i) * (1 + i), 1e-4);
  assert.ok(F.finalValue({ savings: 1000, monthly: 0, stepUp: 0, rate: -5, months: 12 }).value < 1000);
});

test("required monthly payment reaches the target exactly; time to target is consistent", () => {
  const g = { savings: 20000, stepUp: 3, rate: 6, months: 240 };
  const m = F.requiredMonthly(g, 1e6);
  near(F.finalValue({ ...g, monthly: m }).value, 1e6, 1e-3);
  assert.equal(F.requiredMonthly({ ...g, savings: 2e6 }, 1e6), 0);
  assert.equal(F.requiredMonthly({ ...g, months: 0 }, 1e6), null);
  const t = F.monthsToTarget({ savings: 20000, monthly: m * 1.0001, stepUp: 3, rate: 6 }, 1e6, 600);
  assert.equal(t, 240);
  assert.equal(F.monthsToTarget({ savings: 0, monthly: 1, stepUp: 0, rate: 0 }, 1e6, 600), null);
});

test("cost of waiting: later starts end lower at the same age", () => {
  const v = [0, 36, 60, 120].map((delay) => F.finalValue({ savings: 10000, monthly: 1000, stepUp: 0, rate: 6, months: 300, delay }).value);
  assert.ok(v[0] > v[1] && v[1] > v[2] && v[2] > v[3]);
  near(F.finalValue({ savings: 0, monthly: 1000, stepUp: 0, rate: 0, months: 300, delay: 60 }).value, 240000, 1e-6);
});

test("inflation goes both ways", () => near(F.realValue(F.inflate(1000, 3, 120), 3, 120), 1000, 1e-9));

test("returns after the sales charge: both methods, and no figure when the charge is unknown", async () => {
  const { afterCharge } = await import("../src/lib/metrics.ts"), m = { ytd: 0.02, y1: 0.1, y3: null, y5: 0, y10: 1, cagr: 0.05, drawdown: -0.3, vol: 0.12 };
  const n = afterCharge(m, 5, "nav", 10), g = afterCharge(m, 5, "gross", 10), u = afterCharge(m, null, "nav", 10);
  near(n.y1, 1.1 / 1.05 - 1); near(g.y1, 1.1 * 0.95 - 1); near(n.y5, 1 / 1.05 - 1); assert.equal(n.y3, null);
  near(Math.pow(1 + n.cagr, 10), Math.pow(1.05, 10) / 1.05); // the charge is paid once, not every year
  assert.equal(n.drawdown, -0.3); assert.equal(u.y1, null); assert.equal(u.cagr, null);
});
