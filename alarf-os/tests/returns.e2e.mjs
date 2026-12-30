// Phase 01 in the browser and in the database rules. Run after tests/e2e.mjs on the same LOCAL database.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";

const APP = process.env.APP_URL ?? "http://localhost:3100", DB = "postgresql://postgres:postgres@127.0.0.1:54322/postgres", SHOTS = process.env.SHOTS_DIR;
if (!/localhost|127\.0\.0\.1/.test(APP)) throw new Error("Refusing to test against an app that is not local.");
const { chromium } = createRequire(import.meta.url)("playwright"), ok = (m) => console.log("ok  ", m);
const sql = (q) => execFileSync("psql", [DB, "-X", "-q", "-v", "ON_ERROR_STOP=1", "-Atc", q], { stdio: ["ignore", "pipe", "pipe"] }).toString().trim();
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const uid = sql("select id from auth.users limit 1"), S = (x) => `'${x}'`;
const house = (name, o = {}) => { const v = { user_id: uid, name, status: "Untuk Dijual", deal_price: 200000, target_price: 300000, deal_date: "2026-01-01", ...o }; return sql(`insert into projects (${Object.keys(v).join(",")}) values (${Object.values(v).map(S).join(",")}) returning id`); };
const cost = (id, amount, o = {}) => { const v = { user_id: uid, project_id: id, spent_on: "2026-02-01", category: "Renovasi", amount, no_receipt: true, ...o }; return sql(`insert into expenses (${Object.keys(v).join(",")}) values (${Object.values(v).map(S).join(",")}) returning id`); };
// Tried as the signed-in owner through the same door the app uses, then undone.
const as = (q, role = "authenticated") => `begin; select set_config('request.jwt.claims', '{"sub":"${uid}","role":"authenticated"}', true); ${role ? `set local role ${role};` : ""} ${q}; rollback;`;
const no = (q, why, role) => assert.throws(() => sql(as(q, role)), (e) => why.test(e.stderr.toString()) || assert.fail(`${q}\n${e.stderr}`)), yes = (q) => sql(as(q));

// ------------------------------------------------------------ database rules
{
  const id = house("Peraturan", { status: "Terjual", sale_price: 300000, sold_date: "2026-04-01" }), e = cost(id, 40000), open = house("Belum jual"), put = (kind, amount, x = id) => `insert into sale_money (project_id, kind, on_date, amount) values ('${x}', '${kind}', '2026-05-01', ${amount})`, set = (what, x = id) => `update projects set ${what} where id = '${x}'`;
  no(put("in", 1, open), /sale_money_not_sold/); no(put("in", 300001), /sale_money_over_price/); no(put("refund", 1), /sale_refund_over/); no(put("owner", 1), /sale_owner_over_received/); no(`${put("in", 300000)}; ${put("owner", 200001)}`, /sale_owner_over_due/);
  no(`${put("in", 100)}; ${set("paid_date = '2026-07-01'")}`, /sale_money_short/); no(`${put("in", 100)}; ${set("status = 'Untuk Dijual', sold_date = null, sale_price = null")}`, /sale_money_left/); no(`${put("in", 200000)}; ${set("sale_price = 199999")}`, /sale_money_over_price/);
  yes(`${put("in", 100)}; ${put("refund", 100)}; ${set("status = 'Untuk Dijual', sold_date = null, sale_price = null")}`);
  no(set("closed_on = '2026-07-02'"), /closed_needs_money|close_owner_unpaid/); no(`${set("paid_date = '2026-07-01'")}; ${set("closed_on = '2026-07-02'")}`, /close_owner_unpaid/);
  const shut = `${put("in", 300000)}; ${put("owner", 200000)}; ${set("paid_date = '2026-07-01'")}; ${set("closed_on = '2026-07-02'")}`; yes(`${shut}; ${set("notes = 'x'")}; ${set("closed_on = null")}`);
  no(`${shut}; ${set("sale_price = 1")}`, /project_closed/); no(`${shut}; insert into expenses (project_id, spent_on, category, amount) values ('${id}', '2026-07-03', 'Cukai', 1)`, /project_closed/); no(`${shut}; update expenses set amount = 1 where id = '${e}'`, /project_closed/); no(`${shut}; update sale_money set voided_at = now(), void_reason = 'x' where project_id = '${id}'`, /project_closed/);
  no("update sale_money set amount = 1", /permission denied/); no("delete from sale_money", /permission denied/); no(`${put("in", 5)}; update sale_money set voided_at = now(), void_reason = 'x'; update sale_money set notes = 'x'`, /record_voided/);
  ok("sale money stays within the price, the owner's share and the cash received, and a closed project is locked");

  no("delete from expenses", /permission denied/); no("delete from entries", /permission denied/); no(set("no = no") + `; delete from projects where id = '${id}'`, /project_has_records|record_kept/);
  for (const [t, made] of [["expenses", ""], ["vouchers", `insert into vouchers (user_id, project_id, expense_id, paid_on, amount, payee, method, description) values ('${uid}', '${id}', '${e}', '2026-02-01', 10, 'x', 'Tunai', 'x');`], ["entries", `insert into entries (user_id, on_date, ledger, amount, tax, account) values ('${uid}', '2026-02-01', 'Zakat', 1, 'check', 'Bank');`], ["payslips", `insert into staff (user_id, name) values ('${uid}', 'Contoh Z'); insert into payslips (user_id, staff_id, month, paid_on, method, basic) select '${uid}', id, '2020-01-01', '2020-01-31', 'Tunai', 1 from staff where name = 'Contoh Z';`]]) no(`${made} delete from ${t}`, /record_kept/, ""); no("delete from auth.users", /record_kept|project_has_records/, "");
  no(`update expenses set voided_at = now() where id = '${e}'`, /expense_void_reason/); no(`update expenses set voided_at = now(), void_reason = 'x' where id = '${e}'; update expenses set amount = 1 where id = '${e}'`, /record_voided/);
  const slip = `insert into vouchers (project_id, expense_id, paid_on, amount, payee, method, description) values ('${id}', '${e}', '2026-02-01', 10, 'x', 'Tunai', 'x')`;
  no(`${slip}; update expenses set voided_at = now(), void_reason = 'x' where id = '${e}'`, /expense_has_vouchers/); no(`update expenses set voided_at = now(), void_reason = 'x' where id = '${e}'; ${slip}`, /voucher_expense_cancelled/); no(`update expenses set refund = true where id = '${e}'; ${slip}`, /voucher_expense_cancelled/);
  assert.equal(yes(`update expenses set receipt_path = '${uid}/x/r.pdf' where id = '${e}'; select public.is_record_file('${uid}/x/r.pdf')`).split("\n").at(-1), "t");
  no("select * from sale_money", /permission denied/, "anon"); no("select backup_data()", /permission denied/, "anon"); no("select * from duplicate_reviews", /permission denied/, "anon");
  assert.equal(sql(`begin; select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}', true); set local role authenticated; select (select count(*) from sale_money) + (select count(*) from expenses) + (select count(*) from project_summary); rollback;`).split("\n").at(-1), "0");
  yes(`insert into listings (project_id, slug, open, title) values ('${open}', 'rumah-contoh-zz', true, 'x'); ${set("archived_at = now()", open)}; do $$ begin if exists (select 1 from public.listings where project_id = '${open}' and open) then raise exception 'still open'; end if; end $$`);
  ok("money records cannot be deleted by any route, cancelled ones cannot change, and other accounts see nothing");
}

// ------------------------------------------------------------ in the app
const browser = await chromium.launch(), ctx = await browser.newContext({ baseURL: APP, viewport: { width: 1280, height: 900 }, locale: "en-GB", timezoneId: "Asia/Kuala_Lumpur" }), page = await ctx.newPage(), problems = []; page.setDefaultTimeout(12_000); page.on("pageerror", (e) => problems.push(e.message));
const said = (t) => page.getByText(t).filter({ visible: true }).first().waitFor(), press = (n, s = page) => s.getByRole("button", { name: n, exact: true }).click(), box = page.getByRole("dialog"), gone = () => box.waitFor({ state: "hidden" });
const shot = async (n) => { if (SHOTS) { await page.waitForLoadState("networkidle"); await page.screenshot({ path: `${SHOTS}/${n}.png`, fullPage: true }); } };
await page.goto("/login"); await page.getByLabel("Email").fill("owner@example.com"); await page.getByLabel("Password").fill("kata-laluan-1"); await press("Log in"); await page.getByRole("heading", { name: "Dashboard" }).waitFor();
const block = (n) => page.getByRole("region", { name: n, exact: true }), value = async (name) => (await block("Returns").locator("summary").filter({ hasText: name }).innerText()).replace(/\s+/g, " ").replace(name, "").trim();

{ // the acceptance test, start to finish
  const id = house("Contoh Penerimaan"), url = `/projek/${id}`; cost(id, 30000);
  sql(`update projects set reno_budget = 30000, agent_fee = 10000 where id = '${id}'`);
  await page.goto(`${url}?tab=kira`); await said("Projected profit"); assert.equal(await value("Return on Al-Arf capital"), "150.0%"); assert.equal(await value("Simple annualised return"), "–"); await block("Al-Arf capital").getByText("RM10,000").waitFor(); await shot("p1-belum-jual");
  sql(`update projects set status = 'Terjual', sale_price = 300000, sold_date = '2026-04-01' where id = '${id}'`); await page.goto(`${url}?tab=kira`); await said("Booked profit"); await said("RM60,000"); await said("Less outstanding costs, not paid yet"); ok("selling keeps the profit at RM60,000 while RM10,000 is still to be paid");
  const cash = block("Sale money"); await page.goto(`${url}?tab=jualan`); await cash.getByText("Before this project can be closed").waitFor();
  const pay = async (button, amount, date) => { await press(button, cash); await box.getByLabel("Amount").fill(amount); await box.getByLabel("Date").fill(date); await press("Save", box); };
  await pay("Payment received", "30,000", "2026-04-02"); await gone(); await cash.getByText("RM270,000").waitFor(); assert.equal(sql(`select paid_date is null from projects where id = '${id}'`), "t"); await shot("p1-sebahagian");
  await pay("Payment received", "270,001", "2026-07-01"); await said("The payments come to more than the sale price"); await box.getByLabel("Amount").fill("270,000"); await press("Save", box); await gone(); await press("Mark as received in full", cash); await cash.getByRole("button", { name: "Mark as received in full" }).waitFor({ state: "hidden" }); await page.goto(url); await said("Profit, paid in full"); await page.goto(`${url}?tab=jualan`);
  await pay("Pay owner", "200,000", "2026-07-01"); await gone(); await cash.getByText("RM70,000").waitFor(); // 300,000 − 200,000 − 30,000 paid out so far
  await page.goto(`${url}?tab=belanja`); await press("Record expense"); await box.getByLabel("Amount").fill("10000"); await box.getByLabel("Category").selectOption("Komisen ejen"); await box.getByLabel("Date").fill("2026-06-01"); await press("Save expense", box); await gone();
  await page.goto(`${url}?tab=jualan`); await cash.getByText("Everything is paid").waitFor(); await press("Close project", cash); await box.getByLabel("Closed on").fill("2026-07-02"); await press("Close project", box); await cash.getByText("The profit is final").waitFor(); await page.goto(`${url}?tab=kira`); await said("Final profit");
  assert.deepEqual([await value("Return on Al-Arf capital"), await value("ROI on total project cost"), await value("Profit margin"), await value("Simple annualised return"), await value("Average profit per month")], ["150.0%", "25.0%", "20.0%", "302.5%", "RM10,000"]);
  for (const s of await block("Returns").locator("summary").all()) await s.click(); await block("Returns").getByText("Profit ÷ total project cost × 100").waitFor(); await block("Returns").getByText("181").waitFor(); await shot("p1-tutup");
  await page.goto(`${url}?tab=belanja`); await said("This project is closed"); assert.equal(await page.getByRole("button", { name: "Edit expense" }).count(), 0); await page.goto(`${url}?tab=jualan`); await press("Reopen"); await cash.getByText("Everything is paid").waitFor(); await page.goto(url); await said("Profit, paid in full"); ok("the acceptance figures show at closing: 150%, 25%, 20%, 302.5% and RM10,000 a month");
}
{ // refund, finished cost, duplicates
  const id = house("Contoh Pendua"), url = `/projek/${id}`; cost(id, 1000); sql(`update projects set agent_fee = 6000 where id = '${id}'`);
  await page.goto(`${url}?tab=belanja`); await press("Record expense"); await box.getByLabel("Amount").fill("200"); await box.getByLabel("Type").selectOption("refund"); await press("Save expense", box); await gone(); await page.getByTestId("spent").getByText("RM800").waitFor(); await said("−RM200");
  await page.goto(`${url}?tab=kira`); await press("No more to pay: Agent fees"); await page.getByRole("button", { name: "Undo finished: Agent fees" }).waitFor(); assert.equal(sql(`select done_costs from projects where id = '${id}'`), "{agent}"); ok("a refund lowers the costs, and an expected cost can be marked as finished");
  cost(id, 4321, { category: "Pengiklanan", paid_to: "Iklan Contoh", spent_on: "2026-05-01" });
  await page.goto("/kewangan?tahun=2026"); await page.getByRole("button", { name: "New entry" }).first().click(); await box.getByLabel("Ledger").selectOption("Advertisement & promotion"); await box.getByText("record it only in that project's Expenses").waitFor(); await box.getByLabel("Amount").fill("4321"); await box.getByLabel("Date").fill("2026-05-03"); await press("Save entry", box);
  await box.getByText("This may already be recorded").waitFor(); assert.equal(sql("select count(*) from entries where amount = 4321"), "0"); await shot("p1-amaran-pendua"); await press("Close", box);
  sql(`insert into entries (user_id, on_date, ledger, amount, tax, account) values ('${uid}', '2026-05-03', 'Advertisement & promotion', 4321, 'full', 'Bank')`); // an older record, from before the check
  await page.reload(); const row = block("Possible duplicates").getByRole("listitem").filter({ hasText: "RM4,321" }); await row.getByText("Both are advertising of the same amount").waitFor(); await shot("p1-pendua"); await press("Not a duplicate", row); await row.waitFor({ state: "hidden" }); assert.equal(sql("select count(*) from entries where amount = 4321"), "1"); assert.equal(sql("select count(*) from duplicate_reviews"), "1");
  await page.goto(`${url}?tab=belanja`); await press("Record expense"); await box.getByLabel("Amount").fill("4321"); await box.getByLabel("Category").selectOption("Pengiklanan"); await box.getByLabel("Date").fill("2026-05-01"); await box.getByLabel("Paid to").fill("Iklan Contoh"); await press("Save expense", box); await box.getByText("This may already be recorded").waitFor(); await press("Save anyway", box); await gone(); assert.equal(sql("select count(*) from expenses where amount = 4321"), "2"); await page.goto("/kewangan?tahun=2026"); await block("Possible duplicates").waitFor(); assert.equal(await block("Possible duplicates").getByText("RM4,321").count(), 0);
  ok("a cost recorded in both places is flagged before saving and in Finance, and nothing is removed");
}
{ // on a phone
  const phone = await browser.newContext({ baseURL: APP, viewport: { width: 375, height: 812 }, storageState: await ctx.storageState(), deviceScaleFactor: 2, isMobile: true }), m = await phone.newPage();
  for (const [path, n] of [[`/projek/${sql("select id from projects where name = 'Contoh Penerimaan'")}`, "p1-hp-projek"], ["/tetapan", "p1-hp-tetapan"], ["/kewangan?tahun=2026", "p1-hp-kewangan"], [`/projek/${sql("select id from projects where name = 'Contoh Pendua'")}?tab=belanja`, "p1-hp-belanja"]]) { await m.goto(path); await m.waitForLoadState("networkidle"); const w = await m.evaluate(() => document.documentElement.scrollWidth); assert.ok(w <= 375, `${path} is ${w}px wide`); if (SHOTS) await m.screenshot({ path: `${SHOTS}/${n}.png`, fullPage: true }); }
  ok("the new screens fit a phone");
}
await browser.close(); assert.deepEqual(problems, []); console.log("Returns good.");
