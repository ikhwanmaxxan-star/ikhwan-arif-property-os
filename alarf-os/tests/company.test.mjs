import assert from "node:assert/strict";
import { test } from "node:test";
import { calendar, expiring, nudge } from "../src/lib/compliance.ts";
import { isFull } from "../src/lib/full-backup.ts";
import { book, director } from "../src/lib/finance.ts";
import { message, reminders } from "../src/lib/reminders.ts";

const NOW = "2027-01-10";
const co = (o = {}) => ({ incorporated_on: "2024-03-20", from: "2027-01-10", fy_start: 1, cp204: false, wages: [], staff_since: null, filings: [], files: [], ...o });
const filing = (key, o = {}) => ({ key, title: null, due_on: null, done_on: null, skipped: false, reference: null, notes: null, ...o });
const at = (key, o, now = NOW) => calendar(co(o), now).find((i) => i.key === key), due = (key, o, now) => at(key, o, now)?.due;

test("yearly dates follow the registration date and the financial year", () => {
  assert.deepEqual(["annual-return:2027", "accounts:2026", "accounts-ssm:2026", "form-c:2026", "cp204:2028", "form-e:2026"].map((k) => due(k)), ["2027-04-19", "2027-06-30", "2027-07-30", "2027-07-31", "2027-12-02", "2027-03-31"]);
  assert.deepEqual(["accounts:2027", "form-c:2027", "cp204:2028"].map((k) => due(k, { fy_start: 7 }, "2027-07-02")), ["2027-12-31", "2028-01-31", "2027-06-01"]);
  assert.equal(due("form-c:2027", { fy_start: 3 }, "2027-03-02"), "2027-09-30"); // Year ends 28 February: seven months run to the end of September.
});
test("a leap day registration never gives a later date", () => { assert.equal(due("annual-return:2027", { incorporated_on: "2024-02-29" }), "2027-03-30"); assert.equal(due("annual-return:2028", { incorporated_on: "2024-02-29" }, "2028-01-01"), "2028-03-30"); });
test("nothing is asked for from before the company existed", () => {
  const list = calendar(co({ incorporated_on: "2027-01-05" }), NOW).map((i) => i.key);
  assert.ok(!list.includes("annual-return:2027") && !list.includes("accounts:2026") && !list.includes("cp204:2027") && !list.includes("form-e:2026"));
  assert.deepEqual(calendar(co({ incorporated_on: null }), NOW), []);
});
test("dates from before the calendar are to be checked, never called late", () => {
  assert.equal(at("annual-return:2026").state, "before"); assert.equal(at("form-c:2025").state, "before"); assert.equal(at("form-c:2024"), undefined);
  assert.equal(at("annual-return:2027", {}, "2027-04-25").state, "late"); assert.equal(at("annual-return:2027", {}, "2027-04-19").state, "soon"); assert.equal(at("annual-return:2027", {}, "2027-03-19").state, "later");
});
test("sending the accounts early moves the SSM date", () => assert.equal(due("accounts-ssm:2026", { filings: [filing("accounts:2026", { done_on: "2027-04-01" })] }), "2027-05-01"));
test("done, not needed, and an extension", () => {
  const f = [filing("annual-return:2027", { done_on: "2027-01-08" }), filing("form-e:2026", { skipped: true }), filing("form-c:2026", { due_on: "2027-08-31" })];
  assert.equal(at("annual-return:2027", { filings: f }).state, "done"); assert.equal(at("form-e:2026", { filings: f }).state, "skipped"); assert.deepEqual([at("form-c:2026", { filings: f }).due, at("form-c:2026", { filings: f }).usual], ["2027-08-31", "2027-07-31"]);
  assert.equal(at("annual-return:2025", { filings: [filing("annual-return:2025", { done_on: "2025-04-01" })] }, "2031-01-01").state, "done"); // Old proof stays in reach.
});
test("payroll dates only when someone is paid, and tax instalments only when switched on", () => {
  assert.ok(!calendar(co(), NOW).some((i) => /payroll|form-ea|cp204-pay/.test(i.key)));
  assert.equal(due("payroll:2026-12", { wages: ["2026-12-01"] }), "2027-01-15"); assert.equal(due("form-ea:2026", { wages: ["2026-12-01"] }), "2027-02-28"); assert.equal(at("payroll:2027-01", { staff_since: "2027-01-31" }).due, "2027-02-15"); assert.equal(at("payroll:2026-12", { staff_since: "2027-01-01" }), undefined);
  assert.equal(at("payroll:2027-02", { staff_since: "2026-01-01" }), undefined); assert.equal(due("cp204-pay:2027-02", { cp204: true }), "2027-02-15"); assert.equal(at("cp204-pay:2026-12", { cp204: true }), undefined);
});
test("an own date added late is late, not something to check", () => assert.equal(at("own:a", { filings: [filing("own:a", { title: "Insurans", due_on: "2027-01-02" })] }).state, "late"));
test("the bell lists dates and papers, and the phone is told only on some nights", () => {
  const base = { phone: "1", today: true, projects: [], expenses: [], entries: [], loans: [], staff: [] }, d = { ...base, company: co({ files: [{ id: "f", kind: "Insurance", name: "Pejabat", expires_on: "2027-04-20" }] }) };
  assert.equal(reminders(d, "2027-03-30").find((g) => g.name === "Company dates").items.length, 3); // Annual return, Form E and the insurance.
  assert.equal(message(d, "2027-03-29").body, "Still to key in: 1 company date."); assert.equal(message(d, "2027-03-15"), null); assert.equal(message(d, "2027-02-10"), null);
  assert.match(message(d, "2027-04-22").body, /3 company dates/); assert.doesNotMatch(message(d, "2027-04-22").body, /Pejabat|SSM/); assert.deepEqual([0, 1, 4, 14, 29, 30, -5].map(nudge), [true, true, false, true, false, true, true]);
  assert.equal(reminders({ ...base, company: co({ incorporated_on: null }) }, NOW)[0].name, "Details to fill in"); assert.deepEqual(expiring(d.company, "2027-02-18"), []); assert.equal(expiring(d.company, "2027-02-19").length, 1);
});
test("the director account, and a cost paid personally counts for tax but not as company cash", () => {
  let n = 0; const e = (ledger, amount, o = {}) => ({ id: String(n++), on_date: "2027-02-01", ledger, amount, tax: null, account: "Bank", party: null, reference: null, notes: null, receipt_path: null, ...o });
  const list = [e("Owner's money put in", 10000), e("Petrol, toll & parking", 250.4, { tax: "full", account: "Director" }), e("Owner's money paid back", 3000), e("Money taken by the director", 8000), e("Private or personal cost", 500, { tax: "none" }), e("Owner's money put in", 99, { voided_at: "x" }), e("Bank charges", 20, { tax: "full" })], d = director(list);
  assert.deepEqual([d.owed, d.putIn, d.paidFor, d.paidBack, d.taken, d.personal, d.rows.length], [-1249.6, 10000, 250.4, 3000, 8000, 500, 5]);
  const b = book(list, [], [], 2027, 1); assert.deepEqual([b.in, b.out, b.deduct], [10000, 11520, 270.4]);
});
test("leaving out videos is still a full backup when there are none", () => {
  const photo = { media: [{ path: "u/a.jpg" }], expenses: [{ receipt_path: "u/r.pdf" }] }, video = { media: [{ path: "u/a.jpg" }, { path: "u/b.MP4" }] };
  assert.deepEqual([isFull(photo, false), isFull(video, false), isFull(video, true)], [true, false, true]);
});
