import test from "node:test";
import assert from "node:assert/strict";
import { inWords, pv } from "../src/lib/voucher.ts";
import writeExcelFile from "write-excel-file/universal-single-thread";
import { workbook } from "../src/lib/excel.ts";
import { monthName, monthsBack, pay, startLines, DEDUCTIONS, EARNINGS } from "../src/lib/payslip.ts";
import { backupFiles, clean } from "../src/lib/backup.ts";
import { CLIP_LENGTH, MOST, arrange, photoShots, plan } from "../src/lib/reel-plan.ts";
import { en } from "../src/lib/words.ts";
import { CATEGORIES, DOCS, costs, STATUSES, TYPES, budget, saleStep, waiting, expiries, leftText, money, totals, daysToSell, daysText, readRM, videoEmbed, waLink, caption, day } from "../src/lib/calc.ts";
import { deal, draftLink, readDraft } from "../src/lib/deal.ts";
import { axis, goal, short } from "../src/lib/goal.ts";
import { INTEREST, LEDGERS, LOAN, REPAY, book, ledger, loans, range, yearOf } from "../src/lib/finance.ts";
import { message, reminders } from "../src/lib/reminders.ts";
import { askLink, makeSlug } from "../src/lib/listing.ts";

const p = (o = {}) => ({ no: 1, name: "Teres Bangi", area: "Bangi", status: "Reno", deal_price: 200000, target_price: null, sale_price: null, spent: 50000, advance: 0, reno_budget: null, reno_spent: 0, agent_fee: null, agent_spent: 0, snp_fee: null, mutual_fee: null, legal_spent: 0, agreement_end: null, poa_end: null, agreement_signed: null, poa_signed: null, spa_date: null, loan_date: null, paid_date: null, ready_date: null, deal_date: "2026-01-01", listed_date: null, sold_date: null, first_spent: null, closed_on: null, archived_at: null, done_costs: [], received: 0, receipts: 0, owner_settled: 0, finance_spent: 0, holding_spent: 0, marketing_spent: 0, ...o });
const sold = (o = {}) => p({ status: "Terjual", sale_price: 320000, listed_date: "2026-04-01", sold_date: "2026-04-24", ...o });

test("a sold project uses its sale price", () => {
  assert.deepEqual(money(sold({ target_price: 999999 })), { capital: 50000, cost: 50000, outstanding: 0, floor: 250000, ownerDue: 200000, price: 320000, profit: 70000, roi: 140, estimate: false });
});
test("an unsold project uses the target price and is an estimate", () => {
  assert.deepEqual(money(p({ target_price: 300000 })), { capital: 50000, cost: 50000, outstanding: 0, floor: 250000, ownerDue: 200000, price: 300000, profit: 50000, roi: 100, estimate: true });
});
test("no price yet: no profit, not zero", () => {
  const m = money(p());
  assert.equal(m.profit, null); assert.equal(m.roi, null);
});
test("a loss is negative, and zero capital has no ROI", () => {
  assert.equal(money(sold({ sale_price: 200000 })).roi, -100);
  assert.equal(money(sold({ spent: 0 })).roi, null);
});
test("sen are not lost to rounding error", () => {
  assert.equal(money(sold({ deal_price: 0.1, spent: 0.2, sale_price: 0.3 })).profit, 0);
});
test("totals keep estimates out of earned profit", () => {
  const t = totals([sold(), sold({ deal_price: 100000, spent: 0, sale_price: 110000, sold_date: "2026-04-01" }), p({ target_price: 900000 })]);
  assert.equal(t.active, 100000); assert.equal(t.profit, 80000); assert.equal(t.pending, 80000); assert.equal(t.received, 0); assert.equal(t.due, 2);
  const got = totals([sold({ paid_date: "2026-08-01" }), sold({ sale_price: 240000 })]); assert.equal(got.received, 70000); assert.equal(got.pending, -10000); assert.equal(got.active, 50000); assert.equal(t.days, 12);
  assert.equal(t.roi.toFixed(2), "160.00");
  assert.deepEqual(totals([]), { active: 0, profit: 0, received: 0, pending: 0, due: 0, signedDays: null, roi: null, days: null, sold: 0, open: 0 });
});
test("money paid early to the owner is capital, and lowers what is still owed, not the profit", () => {
  const off = money(sold({ spent: 60000, advance: 10000 })), extra = money(sold({ spent: 60000 }));
  assert.equal(off.capital, 60000); assert.equal(off.profit, 70000); assert.equal(off.ownerDue, 190000); assert.equal(off.floor, 250000);
  assert.equal(extra.profit, 60000); assert.equal(extra.ownerDue, 200000); assert.equal(extra.floor, 260000);
  assert.equal(money(sold({ deal_price: 5000, spent: 8000, advance: 8000 })).profit, 312000); // more paid than the net price
});
test("agreements are flagged from 60 days before they end, unless the house is sold", () => {
  const f = (o) => expiries([p(o)], "2026-12-01").map((x) => [x.what, x.left]);
  assert.deepEqual(f({ agreement_end: "2027-01-30", poa_end: "2026-12-08" }), [["Power of attorney", 7], ["Agreement", 60]]);
  assert.deepEqual(f({ agreement_end: "2027-01-31" }), []); assert.deepEqual(f({ poa_end: "2026-11-28" }), [["Power of attorney", -3]]);
  assert.deepEqual(expiries([sold({ poa_end: "2026-12-02" })], "2026-12-01"), []);
  assert.equal(leftText(-3), "ended 3 days ago"); assert.equal(leftText(0), "ends today"); assert.equal(leftText(7), "ends in 7 days");
});
test("expected costs lower the estimate until they are paid, and are never counted twice", () => {
  const plan = { target_price: 300000, spent: 0, reno_budget: 53000, agent_fee: 6000, snp_fee: 3000, mutual_fee: 1500 }, before = money(p({ deal_price: 100000, ...plan }));
  assert.equal(before.outstanding, 63500); assert.equal(before.profit, 136500); assert.equal(before.floor, 163500); assert.equal(before.capital, 0); assert.equal(before.roi.toFixed(1), "215.0");
  // Paying what was expected moves money from expected to spent and leaves the estimate alone.
  const some = money(p({ deal_price: 100000, ...plan, spent: 21500, reno_spent: 20000, legal_spent: 1500 })); assert.equal(some.outstanding, 42000); assert.equal(some.profit, 136500);
  // Passing the plan lowers it, by the excess only.
  assert.equal(money(p({ deal_price: 100000, ...plan, spent: 60000, reno_spent: 60000 })).profit, 129500);
  assert.deepEqual(costs(p({ ...plan, legal_spent: 5000 })).at(-1), { label: "Lawyer fees", plan: 4500, paid: 5000, left: 0 }); assert.deepEqual(costs(p({ agent_fee: 0 })), []);
  // Selling does not make a cost that is still to be paid disappear.
  const done = money(sold({ agent_fee: 6000 })); assert.equal(done.profit, 64000); assert.equal(done.outstanding, 6000);
});
test("sale page links are readable and unique, and WhatsApp says which house", () => {
  assert.equal(makeSlug("Teres 2 Tingkat, Bangi!", "ab12cd34"), "teres-2-tingkat-bangi-ab12cd34"); assert.equal(makeSlug("屋", "ab12cd34"), "house-ab12cd34"); assert.match(makeSlug("x".repeat(120)), /^[a-z0-9-]{6,70}$/);
  const u = { phone: "012-000 0000", title: "Rumah A & B", sold: false, lang: "ms" }, a = askLink(u, "https://x.test/unit/a"); assert.ok(a.startsWith("https://wa.me/60120000000?text=")); assert.match(decodeURIComponent(a), /berminat dengan Rumah A & B[^]*x\.test\/unit\/a$/);
  assert.equal(askLink({ ...u, phone: null }, ""), null);
});
test("finance: a year adds up, and only what may be deducted lowers the profit", () => {
  assert.deepEqual(range(2027, 1), { from: "2027-01-01", to: "2027-12-31" }); assert.deepEqual(range(2027, 10), { from: "2026-10-01", to: "2027-09-30" }); assert.deepEqual(range(2028, 3), { from: "2027-03-01", to: "2028-02-29" });
  assert.equal(yearOf("2026-10-01", 10), 2027); assert.equal(yearOf("2026-09-30", 10), 2026); assert.equal(yearOf("2026-12-31", 1), 2026);
  const names = LEDGERS.flatMap(([, l]) => l.map((x) => x.name)); assert.equal(new Set(names).size, names.length); assert.ok(names.every((n) => n.length <= 60));
  const e = (name, amount, o = {}) => ({ on_date: "2026-05-01", ledger: name, amount, tax: ledger(name).tax, account: "Bank", party: null, ...o });
  const list = [e("Commission income", 5000), e("Rental for premises", 1200.1), e("Entertainment", 301), e("Zakat", 500), e("Vehicle", 60000), e("Fine or penalty", 100), e(LOAN, 100000, { party: "Bank A" }), e(REPAY, 2000, { party: " bank  a" }), e(INTEREST, 400, { party: "Bank A" }), e("Other expense", 50, { tax: "full" }), e("Bank charges", 9, { on_date: "2027-01-01" })];
  const slips = [{ month: "2026-05-01", gross: 3000, employer: [{ amount: 390 }], voided_at: null }, { month: "2026-05-01", gross: 9999, employer: [], voided_at: "x" }], b = book(list, [sold(), sold({ sold_date: "2027-02-01" }), p({ spent: 777 })], slips, 2026, 1);
  assert.equal(b.in, 105000); assert.equal(b.out, 64551.1); assert.equal(b.profit, 70000); assert.equal(b.salaries, 3390); assert.equal(b.deduct, 1800.6); assert.equal(b.taxable, 69809.4); assert.equal(b.waiting, 777); assert.equal(b.list.length, 10);
  const capped = book([e("Secretary & tax filing fees", 18000), e("Accounting & audit", 4000)], [], [], 2026, 1); assert.equal(capped.deduct, 19000); assert.equal(capped.out, 22000);
  const [l, ...rest] = loans(list); assert.equal(rest.length, 0); assert.deepEqual([l.name, l.borrowed, l.repaid, l.interest, l.left], ["Bank A", 100000, 2000, 400, 98000]);
});
test("reminders list what is missing and stay quiet when nothing is", () => {
  const none = { phone: "01", today: true, projects: [], expenses: [], entries: [], loans: [], staff: [] }; assert.deepEqual(reminders(none, "2026-12-29"), []); assert.equal(message(none, "2026-12-29"), null); assert.match(message({ ...none, today: false }, "2026-12-29").title, /Nothing recorded/);
  const names = (d, now) => reminders({ ...none, ...d }, now).flatMap((g) => g.items.map((x) => `${x.title}|${x.note}`));
  const staff = [{ name: "Ali", since: "2026-11-20", months: ["2026-11-01"] }]; assert.deepEqual(names({ staff }, "2026-12-24"), []); assert.deepEqual(names({ staff }, "2026-12-25"), ["Ali|December 2026"]); assert.deepEqual(names({ staff }, "2027-01-02"), ["Ali|December 2026"]);
  const loan = (l, on_date, amount, party = "Bank A") => ({ ledger: l, on_date, amount, party }), lent = [loan(LOAN, "2026-01-01", 1000), loan(REPAY, "2026-11-28", 100, "bank  a")]; assert.deepEqual(names({ loans: lent }, "2026-12-29"), []); assert.equal(names({ loans: lent }, "2026-12-30").length, 1); assert.deepEqual(names({ loans: [...lent, loan(REPAY, "2026-11-29", 900)] }, "2027-05-01"), []);
  const m = message({ ...none, phone: null, entries: [{ id: "e", ledger: "Zakat", on_date: "2026-05-01", amount: 5 }] }, "2026-12-29"); assert.equal(m.body, "Still to key in: 1 receipt, 1 detail."); assert.equal(m.count, 2);
});
test("the yearly target counts sales in the month they were booked", () => {
  const list = [sold({ sold_date: "2026-12-31", listed_date: null }), sold({ sold_date: "2027-01-01", paid_date: "2027-02-01" }), sold({ sold_date: "2027-03-02", sale_price: 240000 }), sold({ sold_date: "2027-03-09" }), p({ target_price: 300000 })], g = goal(list, 2027, 200000, "2027-04-01");
  assert.equal(g.total, 130000); assert.deepEqual(g.months.slice(0, 4).map((m) => [m.profit, m.homes.length]), [[70000, 1], [0, 0], [60000, 2], [0, 0]]); assert.equal(g.pending, 60000); assert.equal(g.percent, 65); assert.equal(g.left, 70000); assert.equal(g.average, 50000); assert.equal(g.need, 2); assert.equal(g.ahead, 50000); assert.deepEqual([g.first, g.last, g.over], [2026, 2028, false]);
  const none = goal(list, 2026, null, "2027-04-01"); assert.equal(none.total, 70000); assert.equal(none.percent, null); assert.equal(none.need, null); assert.equal(none.over, true);
  assert.equal(goal([], 2027, 500000, "2027-01-01").need, null); assert.equal(goal(list, 2027, 100000, "2027-04-01").left, 0);
  assert.deepEqual(axis([0, 288000]), [0, 100000, 200000, 300000]); assert.deepEqual(axis([-6000, 90100]), [-50000, 0, 50000, 100000]); assert.deepEqual(axis([0]), [0]); assert.equal(short(-50000), "−50K"); assert.equal(short(1500000), "1.5M");
});
test("the deal calculator finds the highest net price that keeps the profit", () => {
  const base = { sale: 300000, reno: 50000, buffer: 10, agent: 6000, snp: 3000, mutual: 1500, want: 60000, mode: "rm" }, a = deal(base);
  assert.equal(a.spend, 65500); assert.equal(a.max, 174500); assert.equal(a.at(a.max).profit, 60000); assert.equal(a.at(190000).profit, 44500); assert.equal(a.at(a.max, 270000).profit, 30000); assert.equal(a.at(a.max).floor, 240000);
  const b = deal({ ...base, want: 100, mode: "roi" }); assert.equal(b.want, 65500); assert.equal(b.at(b.max).roi, 100);
  assert.ok(deal({ ...base, sale: 100000 }).max < 0); const c = deal({ ...base, reno: 333.33 }); assert.ok(c.at(c.max).profit >= 60000);
  const d = { deal_price: 174500, target_price: 300000, reno_budget: 55000.5 }, back = readDraft(Object.fromEntries(new URL(draftLink({ ...d, agent_fee: 0 }), "http://x").searchParams)); assert.deepEqual(back, d);
  assert.deepEqual(readDraft({ bersih: "-5", sasaran: "abc", reno: ["1", "2"], ejen: "1e9" }), {});
});
test("renovation budget: near from 80%, over only when passed", () => {
  const b = (reno_spent, reno_budget = 40000) => budget({ reno_spent, reno_budget });
  assert.equal(b(5, null), null); assert.equal(b(31999.99).level, "ok"); assert.equal(b(32000).level, "near");
  assert.equal(b(40000).level, "near"); assert.equal(b(40000).left, 0); assert.equal(b(40000.01).level, "over"); assert.equal(b(45000).left, -5000);
});
test("the Excel file keeps text as text and leaves estimates out of real profit", async () => {
  const row = (o) => ({ ...sold(o), id: "a", reno_budget: null, reno_spent: 0, owner_id: "o" });
  const book = workbook({ entries: [{ on_date: "2026-05-01", ledger: "Zakat", amount: 5, tax: "check", account: "Bank", party: "=1+1", reference: null, notes: null, receipt_path: null }], settings: { company: "X" }, projects: [row(), { ...row({ status: "Reno", target_price: 300000 }), id: "b", no: 2 }], expenses: [], owners: [{ id: "o", name: "=1+1", phone: "0120000001" }], media: [], docs: [], vouchers: [], sale: [], staff: [], payslips: [], tasks: [{ project_id: "b", title: "=1+1", staff_id: null, due_on: "2026-12-30", done_at: null }], activity: [{ id: "x", project_id: "a", at: "2026-12-23T17:00:00Z", subject: "projects", action: "changed", detail: { changes: { status: ["Deal", "Reno"] } } }], on: "2026-12-23" }), [, projects, , , owners] = book;
  assert.ok((await writeExcelFile(book).toArrayBuffer()).byteLength > 5000);
  const [tasks, log] = ["Tasks", "Activity"].map((n) => book.find((x) => x.sheet === n)); assert.equal(tasks.data[1][2].type, String); assert.deepEqual(log.data[1].slice(1, 2).concat(log.data[1].slice(4)).map((c) => c.value), ["01:00", "Project changed", "Status: Deal → Reno"]);
  const col = (t) => projects.data[0].findIndex((c) => c.value === t);
  assert.equal(projects.data[1][col("Actual profit (RM)")].value, 70000); assert.equal(projects.data[2][col("Actual profit (RM)")], null); assert.equal(projects.data[2][col("Estimated profit (RM)")].value, 50000);
  assert.equal(owners.data[1][0].type, String); assert.equal(owners.data[1][1].value, "0120000001");
});
test("voucher numbers and amounts in words", () => {
  const w = (n) => inWords(n).replace(/^Ringgit Malaysia | only$/g, "");
  for (const [n, t] of [[10000, "ten thousand"], [70000, "seventy thousand"], [1000, "one thousand"], [1100, "one thousand one hundred"], [11, "eleven"], [15.5, "fifteen and fifty sen"], [12345.67, "twelve thousand three hundred forty-five and sixty-seven sen"], [1001000, "one million one thousand"], [101000, "one hundred one thousand"], [0.05, "five sen"], [8.2, "eight and twenty sen"], [0, "zero"]]) assert.equal(w(n), t);
  assert.equal(pv(7), "PV-0007"); assert.equal(pv(12345), "PV-12345");
});
test("a sale moves from booking to money received, and cash buyers can skip the loan", () => {
  assert.equal(saleStep(p()), null);
  assert.deepEqual(saleStep(sold(), "2026-05-04"), { label: "Booking", received: false, days: 10 });
  assert.equal(saleStep(sold({ spa_date: "2026-05-01" })).label, "SPA"); assert.equal(saleStep(sold({ spa_date: "2026-05-01", paid_date: "2026-08-01" })).received, true);
});
test("waiting counts from the first signature and stops at the sale", () => {
  const w = (o) => waiting(p(o), "2026-12-01");
  assert.equal(w({}), null); assert.equal(w({ agreement_signed: "2026-12-05" }), null); assert.equal(waiting(sold({ agreement_signed: "2026-01-01" }), "2026-12-01"), null);
  assert.deepEqual(w({ agreement_signed: "2026-11-21", poa_signed: "2026-11-11" }), { since: "2026-11-11", days: 20, level: "ok" });
  assert.equal(w({ poa_signed: "2026-09-02" }).level, "long"); assert.equal(w({ poa_signed: "2026-06-04" }).level, "late"); assert.equal(w({ poa_signed: "2026-06-05" }).level, "long");
});
test("backup names are safe, unique and never drop a file", () => {
  assert.equal(clean('a/b\\c:"d"?. '), "a b c d");
  const e = { category: "Renovasi", spent_on: "2026-01-02", amount: 10, paid_to: "A/B", receipt_path: "u/p/x.pdf" };
  const f = backupFiles({ project: { id: "i", no: 1, name: "Blok A/2" }, expenses: [{ ...e, receipt: "https://x" }, e], media: [], docs: [], vouchers: [] });
  assert.deepEqual(f.map((x) => x.name), ["Project 1 - Blok A 2/Receipts/01 2026-01-02 Renovation RM10.00 A B.pdf", "Project 1 - Blok A 2/Receipts/02 2026-01-02 Renovation RM10.00 A B.pdf"]); assert.equal(f[1].url, "");
});
test("days to sell", () => {
  assert.equal(daysToSell(sold()), 23);
  const signed = { agreement_signed: "2027-01-01", sold_date: "2027-02-01", listed_date: null };
  assert.equal(daysToSell(sold(signed)), 31); assert.equal(daysToSell(sold(signed), "signed"), 31);
  const ready = { agreement_signed: "2026-12-12", ready_date: "2027-01-01", sold_date: "2027-01-15" };
  assert.equal(daysToSell(sold(ready)), 14, "an early advert does not count the renovation"); assert.equal(daysToSell(sold({ ...ready, listed_date: "2027-01-05" })), 10); assert.equal(daysToSell(sold(ready), "signed"), 34);
  assert.equal(daysToSell(sold({ ready_date: "2026-05-30" })), 23, "sold before it was finished: counted from the advert");
  assert.equal(daysToSell(sold({ listed_date: null })), null, "never from the deal date"); assert.equal(daysToSell(sold(), "signed"), null);
  assert.equal(daysToSell(sold({ sold_date: "2026-04-01" })), 0);
  assert.equal(daysToSell(sold({ listed_date: null, deal_date: null })), null);
  assert.equal(daysToSell(p({ sold_date: "2026-04-01" })), null);
  assert.equal(daysText(0), "Same day"); assert.equal(daysText(23), "23 days"); assert.equal(daysText(1), "1 day");
});
test("typed amounts", () => {
  assert.equal(readRM("RM 12,500.50"), 12500.5); assert.equal(readRM("1200"), 1200);
  for (const bad of ["", "abc", "-5", "1.234", "12k"]) assert.equal(readRM(bad), null, bad);
});
test("video links", () => {
  assert.equal(videoEmbed("https://youtu.be/dQw4w9WgXcQ?si=x"), "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
  assert.equal(videoEmbed("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=3"), "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
  assert.equal(videoEmbed("https://youtube.com/shorts/dQw4w9WgXcQ"), "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
  assert.equal(videoEmbed("https://drive.google.com/file/d/1AbC_d-9/view?usp=sharing"), "https://drive.google.com/file/d/1AbC_d-9/preview");
  assert.equal(videoEmbed("https://www.tiktok.com/@a/video/1"), null);
  assert.equal(videoEmbed("https://evil.com/youtube.com/watch?v=dQw4w9WgXcQ"), null);
  assert.equal(videoEmbed("not a link"), null);
});
test("whatsapp links and dates", () => {
  assert.equal(waLink("012-345 6789"), "https://wa.me/60123456789"); assert.equal(waLink("+60 12-345 6789"), "https://wa.me/60123456789");
  assert.equal(waLink("abc"), null);
  assert.equal(day("2026-04-01"), "1 Apr 2026"); assert.equal(day(null), "–");
});
test("the caption never claims a sale that has not happened, and never shows cost or profit", () => {
  const s = { company: "Al-Arf Sdn. Bhd.", phone: "012-345 6789", handle: null };
  const c = caption(sold(), s, 23, false);
  assert.match(c, /SOLD/); assert.match(c, /23 days/); assert.doesNotMatch(c, /320|250|70,000/);
  assert.match(caption(sold(), s, 23, true), /RM320,000/);
  assert.match(caption(sold(), s, 0, false), /the same day/);
  assert.doesNotMatch(caption(p(), s, null, true), /sold/i);
  const ms = caption(sold(), s, 23, true, "ms"); assert.match(ms, /TERJUAL/); assert.match(ms, /23 hari/); assert.match(ms, /Harga jual: RM320,000/); assert.doesNotMatch(caption(p(), s, null, true, "ms"), /terjual/i);
});
test("payslip sums, months and last month's lines", () => {
  assert.deepEqual(pay(2000, [{ label: "Elaun", amount: 200.1 }, { label: "Komisen", amount: 0.2 }], [{ label: "KWSP", amount: 242 }]), { gross: 2200.3, deducted: 242, net: 1958.3 });
  assert.equal(monthName("2026-12-01"), "December 2026"); assert.deepEqual(monthsBack("2027-02-24", 3), ["2027-02-01", "2027-01-01", "2026-12-01"]);
  assert.deepEqual(startLines(EARNINGS, [{ label: "Elaun", amount: 200 }, { label: "Komisen", amount: 900 }, { label: "Bonus", amount: 500 }]).map((l) => l.label + l.amount), ["Allowance200", "Commission", "Overtime", "Bonus"]);
  assert.equal(startLines(DEDUCTIONS, [{ label: "KWSP (EPF)", amount: 242 }])[0].amount, "242", "payslips made before the change to English still carry over");
});
test("stored names are shown in English, and typed text is left alone", () => {
  const same = new Set(["Deal", "Reno", "Mutual agreement", "Power of attorney", "Apartment", "Flat", "Townhouse", "Semi-D"]);
  for (const v of [...STATUSES, ...CATEGORIES, ...DOCS, ...TYPES]) assert.equal(en(v) === v, same.has(v), v);
  assert.equal(en("Untuk Dijual"), "For Sale"); assert.equal(en("Pasang jubin"), "Pasang jubin"); assert.equal(en("constructor"), "constructor");
});
test("a video pairs photos in order, shows spare after photos and ends on the closing card", () => {
  const kinds = (b, a) => plan(photoShots(b, a), 2.6).scenes.map((s) => s.kind).join(" ");
  assert.equal(kinds(1, 1), "pair end"); assert.equal(kinds(1, 3), "pair after after end"); assert.equal(kinds(3, 1), "pair end"); assert.equal(kinds(0, 1), "after end"); assert.deepEqual(plan([], 2.6), { scenes: [], length: 0 });
  assert.ok(plan(photoShots(MOST, MOST), 2.6).length <= 30);
});
test("clips take their place in the running order with no gap, and the closing card follows the last step", () => {
  const { scenes, length } = plan([{ kind: "clip", clip: 1, length: 3.3 }, ...photoShots(1, 2), { kind: "clip", clip: 0, length: CLIP_LENGTH }], 1.5); let at = 0;
  assert.deepEqual(scenes.map((s) => s.kind), ["clip", "pair", "after", "clip", "end"]); assert.equal(scenes.at(-1).last.clip, 0);
  for (const s of scenes) { assert.ok(Math.abs(s.start - at) < 0.02); at = s.start + s.length; }
  assert.ok(Math.abs(length - at) < 0.02);
});
test("the order the user set is kept when steps are added or removed", () => { assert.deepEqual(arrange(["c", "a", "b"], ["a", "c", "d"]), ["c", "a", "d"]); assert.deepEqual(arrange([], ["a", "b"]), ["a", "b"]); });
