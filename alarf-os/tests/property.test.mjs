import assert from "node:assert/strict";
import { test } from "node:test";
import { attention, history, late, nextStep, timeline, when } from "../src/lib/property.ts";
import { reminders } from "../src/lib/reminders.ts";
import { position } from "../src/lib/returns.ts";

const NOW = "2026-12-31";
const house = (o = {}) => ({ id: "p", no: 1, name: "Contoh", status: "Reno", deal_price: 200000, target_price: 300000, sale_price: null, spent: 40000, advance: 0, reno_budget: 50000, reno_spent: 30000, agent_fee: 0, agent_spent: 0, snp_fee: 0, mutual_fee: 0, legal_spent: 0, finance_spent: 0, holding_spent: 0, marketing_spent: 0, received: 0, receipts: 0, owner_settled: 0, done_costs: [], deal_date: "2026-06-01", agreement_signed: "2026-06-02", poa_signed: "2026-06-02", agreement_end: null, poa_end: null, ready_date: null, listed_date: null, sold_date: null, spa_date: null, loan_date: null, paid_date: null, closed_on: null, archived_at: null, first_spent: "2026-06-05", ...o });
const both = [{ kind: "Mutual agreement" }, { kind: "Power of attorney" }], task = (o = {}) => ({ id: "t", project_id: "p", title: "Cat dinding", notes: null, due_on: null, staff_id: null, done_at: null, created_at: "", ...o });
const ask = (o = {}, d = {}) => { const project = house(o); return attention({ project, expenses: [], docs: both, tasks: [], slips: [], ...d }, position(project, NOW), NOW).map((n) => `${n.level}: ${n.title}`); };

test("a project in good order asks for nothing", () => assert.deepEqual(ask(), []));
test("warnings: ending and missing agreements, losses, budget and late tasks, the urgent ones first", () => {
  assert.deepEqual(ask({ poa_end: "2027-01-30", agreement_end: "2027-02-15" }), ["bad: Power of attorney ends in 30 days", "warn: Agreement ends in 46 days"]);
  assert.deepEqual(ask({ poa_end: "2026-12-30" }), ["bad: Power of attorney ended 1 day ago"]);
  assert.deepEqual(ask({ poa_signed: null }), ["bad: No signing date for the power of attorney"]); assert.deepEqual(ask({ poa_signed: null, spent: 0, reno_spent: 0 }), []);
  assert.deepEqual(ask({ target_price: 260000 }), []); assert.deepEqual(ask({ target_price: 259999 }), ["bad: Heading for a loss"]);
  assert.deepEqual(ask({ reno_spent: 40000 }), ["warn: Renovation budget is nearly used up"]); assert.deepEqual(ask({ reno_spent: 50001, spent: 50001 }), ["bad: Renovation is over budget"]);
  assert.deepEqual(ask({ reno_spent: 40000 }, { tasks: [task({ due_on: "2026-12-30" }), task({ due_on: NOW }), task({ due_on: "2026-01-01", done_at: "x" })] }), ["bad: Task late: Cat dinding", "warn: Renovation budget is nearly used up"]);
  assert.equal(late(task({ due_on: NOW }), NOW), false);
});
test("still to do: documents, target price, expected costs, receipts and what closing needs", () => {
  assert.deepEqual(ask({}, { docs: [{ kind: "Geran" }] }), ["todo: Upload the signed mutual agreement and power of attorney"]);
  assert.deepEqual(ask({ target_price: null }), ["todo: Enter a target price"]); assert.deepEqual(ask({ agent_fee: null }), ["todo: Enter the expected agent fees"]);
  const e = (id, o = {}) => ({ id, voided_at: null, receipt_path: null, no_receipt: false, ...o });
  assert.deepEqual(ask({}, { expenses: [e("a"), e("b", { voided_at: "x" }), e("c", { receipt_path: "x" }), e("d", { no_receipt: true }), e("f")], slips: ["f"] }), ["todo: Attach 1 receipt"]);
  const sold = { status: "Terjual", sale_price: 300000, sold_date: "2026-11-01" };
  assert.deepEqual(ask({ ...sold, poa_end: "2026-01-01" }).slice(0, 2), ["todo: Mark the sale money as received in full", "todo: Pay the owner the rest of the net price, and record it"]);
  assert.deepEqual(ask({ ...sold, paid_date: "2026-12-01", owner_settled: 200000, closed_on: "2026-12-02" }, { docs: [] }), []);
  assert.deepEqual(ask({ archived_at: "x", poa_end: "2026-12-30", target_price: null }), []);
});
test("the next step is the first one not marked", () => {
  assert.equal(nextStep(house({ agreement_signed: null })), "Agreement signed"); assert.equal(nextStep(house()), "Renovation finished"); assert.equal(nextStep(house({ ready_date: "2026-10-01" })), "Booking"); assert.equal(nextStep(house({ closed_on: "2026-12-01" })), null);
});
test("the timeline is in date order, leaves out cancelled records, and marks what is still ahead", () => {
  const e = (spent_on, o = {}) => ({ spent_on, category: "Renovasi", amount: 10, voided_at: null, refund: false, ...o });
  const t = timeline({ project: house({ poa_end: "2027-06-02" }), expenses: [e("2026-06-09"), e("2026-06-01", { voided_at: "x" }), e("2026-07-01", { category: "Bayaran kepada owner" })], sale: [], tasks: [task({ due_on: "2027-01-05" }), task({ due_on: "2026-01-05", done_at: "x" })] }, NOW);
  assert.deepEqual(t.map((x) => `${x.on} ${x.title}${x.ahead ? " *" : ""}`), ["2026-06-01 Deal agreed", "2026-06-02 Mutual agreement signed", "2026-06-02 Power of attorney signed", "2026-06-09 First expense paid", "2026-07-01 Payment to the owner", "2027-01-05 Task due: Cat dinding *", "2027-06-02 Power of attorney ends *"]);
});
test("the history reads as words, in Malaysian time, and joins photos added together", () => {
  const a = (subject, action, detail, at = "2026-12-30T16:05:00+00:00") => ({ id: "x", project_id: "p", at, subject, action, detail });
  const h = history([a("projects", "changed", { name: "Contoh", changes: { status: ["Reno", "Untuk Dijual"], target_price: [null, 300000], sold_date: [null, "2026-12-01"], notes: [], responsible: [null, "Ali"], archived_at: [null, "2026"], done_costs: [[], ["agent"]] } }), a("expenses", "cancelled", { category: "Renovasi", amount: 1250.5, paid_to: "Kedai", refund: false, void_reason: "Silap" }), a("media", "added", { kind: "before" }), a("media", "added", { kind: "before" }), a("media", "added", { kind: "after" }), a("vouchers", "added", { no: 7, amount: 10, payee: "Ali" }), a("tasks", "done", { title: "Cat" }), a("expenses", "changed", { category: "Renovasi", amount: 5, changes: { receipt_path: [null, "secret/path.pdf"] } })]);
  assert.deepEqual(h.map((x) => x.title), ["Project changed", "Expense cancelled", "2 before photos added", "After photo added", "Voucher PV-0007 added", "Task done", "Expense changed"]);
  assert.deepEqual(h[0].notes, ["Status: Reno → For Sale", "Target price: empty → RM300,000", "Booking: empty → 1 Dec 2026", "Notes changed", "Responsible person: you → Ali", "Archived", "Costs with nothing more to pay: none → Agent fees"]);
  assert.deepEqual(h[1].notes, ["RM1,250.50 · Renovation · Kedai", "Reason: Silap"]); assert.deepEqual(h[6].notes, ["RM5 · Renovation", "Receipt attached"]);
  assert.deepEqual(when("2026-12-30T16:05:00+00:00"), { on: "2026-12-31", time: "00:05" });
});
test("tasks due are in the reminders", () => {
  const g = reminders({ phone: "1", today: true, projects: [], expenses: [], entries: [], loans: [], staff: [], tasks: [{ title: "Cat", due_on: "2026-12-30", project_id: "p", no: 3 }] }, NOW);
  assert.deepEqual(g.map((x) => [x.name, x.items[0].note]), [["Tasks due", "Project 3 · Was due 30 Dec 2026"]]);
});
