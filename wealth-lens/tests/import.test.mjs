import test from "node:test";
import assert from "node:assert/strict";
import * as I from "../src/lib/import.ts";
import { demoFunds, demoPrices } from "../src/lib/demo.ts";
import { seedFunds } from "../src/lib/registry.ts";
const T = "2026-12-23";

test("dates: day first, ISO, words, Excel numbers, and impossible dates", () => {
  assert.equal(I.parseDate("5/3/2024"), "2024-03-05"); assert.equal(I.parseDate("2024-3-5"), "2024-03-05");
  assert.equal(I.parseDate("5 Mac 2024"), "2024-03-05"); assert.equal(I.parseDate("31 Dis 2023"), "2023-12-31"); assert.equal(I.parseDate("1 August 2023"), "2023-08-01");
  assert.equal(I.parseDate(45356), "2024-03-05"); assert.equal(I.parseDate("31/02/2024"), null); assert.equal(I.parseDate("3/25/2024"), null); assert.equal(I.parseDate("n/a"), null);
});
test("numbers", () => { assert.equal(I.parseNumber("RM 1,234.50"), 1234.5); assert.equal(I.parseNumber("0.2512"), 0.2512); assert.equal(I.parseNumber("-"), null); assert.equal(I.parseNumber(""), null); assert.equal(I.parseNumber("1.2.3"), null); });
test("CSV quoting and separators", () => { assert.deepEqual(I.parseCsv('\uFEFFa,b\r\n"x, ""y""",2\r\n\r\n'), [["a", "b"], ['x, "y"', "2"]]); assert.deepEqual(I.parseCsv("a;b\n1;2"), [["a", "b"], ["1", "2"]]); });
test("NAV import finds bad rows, duplicates, conflicts, gaps and jumps", () => {
  const old = { fundId: "x", nav: [{ d: "2024-01-02", nav: 1 }, { d: "2024-01-03", nav: 1.01 }], dists: [], splits: [] };
  const r = I.checkSeries(I.parseCsv("Tarikh,NAV per unit\n2024-01-02,1\n2024-01-03,1.02\n2024-01-04,abc\nbad,1\n2024-01-05,1.03\n2024-01-05,1.03\n2024-01-05,1.09\n2030-01-01,1\n2024-02-05,1.5"), "nav", old, T);
  const c = r.issues.map((x) => x.code);
  for (const k of ["conflict", "number", "date", "dup-file", "future", "gap", "jump"]) assert.ok(c.includes(k), k);
  assert.equal(r.total, 9); assert.deepEqual(r.rows.map((x) => x.state), ["same", "changed", "new", "new"]);
  assert.equal(I.checkSeries([["a", "b"]], "nav", undefined, T).issues[0].code, "columns");
});
test("a split explains a jump; distributions in sen are refused; unclear ratios are refused", () => {
  const p = { fundId: "x", nav: [{ d: "2024-01-02", nav: 1 }, { d: "2024-01-03", nav: 0.5 }], dists: [], splits: [{ d: "2024-01-03", ratio: 2 }] };
  assert.equal(I.quality(p).length, 0); assert.equal(I.quality({ ...p, splits: [] }).length, 1);
  assert.ok(I.checkSeries([["date", "distribution"], ["2024-01-03", 1.5]], "dist", p, T).issues.some((x) => x.code === "sen"));
  assert.equal(I.checkSeries([["date", "ratio"], ["2024-01-03", "2:1"]], "split", p, T).rows[0].v, 2);
  assert.equal(I.checkSeries([["date", "ratio"], ["2024-01-03", "1:2"]], "split", p, T).rows.length, 0);
});
test("fund import keeps blanks blank and rejects unsafe links", () => {
  const r = I.checkFunds([["name", "provider", "risk", "source_url", "shariah"], ["A", "B", "", "javascript:alert(1)", "Ya"], ["A", "B", "", "", ""], ["", "B", "", "", ""]]);
  assert.deepEqual(r.rows[0].fund, { name: "A", provider: "B", shariah: true }); assert.equal(r.issues.length, 2);
});
test("templates import cleanly, exports cannot run as formulas", () => {
  for (const k of ["nav", "dist", "split"]) assert.equal(I.checkSeries(I.parseCsv(I.toCsv(I.TEMPLATES[k])), k, undefined, T).issues.length, 0, k);
  assert.equal(I.checkFunds(I.parseCsv(I.toCsv(I.TEMPLATES.fund))).issues.length, 0);
  assert.ok(I.toCsv([["=1+1", "-5"]]).includes("'=1+1,-5"));
});
test("demo data is fictional, clean and plausible; real funds ship unverified, and fees only with a dated official document", () => {
  for (const f of demoFunds) assert.ok(f.demo && /^(Fund (Alpha|Beta|Gamma)|Demo )/.test(f.name));
  for (const p of demoPrices) assert.deepEqual(I.quality(p), [], p.fundId);
  for (const f of seedFunds) { assert.equal(f.demo, false); for (const k of ["sizeM", "risk", "verifiedAt"]) assert.equal(f[k], null); const sourced = /^https:/.test(f.phsUrl ?? "") && /^\d{4}-\d\d-\d\d$/.test(f.phsDate ?? ""); if (!sourced) for (const k of ["mgmtFee", "trusteeFee", "salesCharge"]) assert.equal(f[k], null); }
});

test("a bulk file is split by fund, keeps its row numbers and never guesses", () => {
  const funds = [{ id: "a", name: "Fund One", code: "ONE" }, { id: "b", name: "Fund Two", code: null }, { id: "c", name: "Twin" }, { id: "d", name: "Twin" }];
  const r = I.byFund(I.parseCsv("fund,date,nav\nONE,2024-01-02,1\nfund two,2024-01-02,2\nONE,2024-01-03,x\nTwin,2024-01-02,1\nNope,2024-01-02,1"), funds);
  assert.deepEqual(r.groups.map((g) => g.fund.id), ["a", "b"]); assert.deepEqual(r.unknown.map((u) => u.row), [5, 6]);
  const c = I.checkSeries(r.groups[0].table, "nav", undefined, T); assert.equal(c.rows.length, 1); assert.equal(c.issues[0].row, 4);
});
test("merging keeps stored values unless replacing is asked for", () => {
  const old = { fundId: "x", nav: [{ d: "2024-01-02", nav: 1 }], dists: [], splits: [] }, rows = [{ d: "2024-01-02", v: 2, row: 2, state: "changed" }, { d: "2024-01-01", v: 3, row: 3, state: "new" }];
  assert.deepEqual(I.merge(old, "x", "nav", rows, false).nav, [{ d: "2024-01-01", nav: 3 }, { d: "2024-01-02", nav: 1 }]);
  assert.equal(I.merge(old, "x", "nav", rows, true).nav[1].nav, 2); assert.equal(old.nav.length, 1);
});
