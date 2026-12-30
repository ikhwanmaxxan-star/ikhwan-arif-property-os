// Phase 02 in the browser and in the database rules. Run after tests/returns.e2e.mjs on the same LOCAL database.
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
const log = (id) => sql(`select string_agg(subject || ' ' || action, ', ' order by at) from activity where project_id = '${id}'`);
{
  const id = house("Sejarah"), e = cost(id, 100), staff = sql(`insert into staff (user_id, name) values ('${uid}', 'Penyelia Contoh') returning id`); assert.equal(log(id), "projects added, expenses added");
  no("update activity set subject = 'x'", /permission denied/); no("delete from activity", /permission denied/); no(`insert into activity (user_id, project_id, subject, action) values ('${uid}', '${id}', 'x', 'added')`, /permission denied/); no("select public.log_activity()", /permission denied|trigger/);
  no("select * from tasks", /permission denied/, "anon"); no("select * from activity", /permission denied/, "anon");
  assert.equal(sql(`begin; select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}', true); set local role authenticated; select (select count(*) from tasks) + (select count(*) from activity); rollback;`).split("\n").at(-1), "0");
  assert.equal(yes(`insert into tasks (project_id, title, staff_id) values ('${id}', 'Cuba', '${staff}'); update tasks set done_at = now() where title = 'Cuba'; delete from tasks where title = 'Cuba'; select string_agg(action, ',' order by at) from activity where project_id = '${id}' and subject = 'tasks'`).split("\n").at(-1), "added,done,removed");
  sql(`update projects set responsible_id = '${staff}', notes = 'rahsia' where id = '${id}'`); assert.equal(sql(`select detail->'changes'->'responsible'->>1 || (detail->'changes'->>'notes') from activity where project_id = '${id}' and action = 'changed'`), "Penyelia Contoh[]");
  sql(`update expenses set no_receipt = false where id = '${e}'`); sql(`update projects set name = name where id = '${id}'`); sql(`update expenses set voided_at = now(), void_reason = 'x' where id = '${e}'`); assert.equal(log(id), "projects added, expenses added, projects changed, expenses cancelled");
  sql(`delete from staff where id = '${staff}'`); assert.equal(sql(`select responsible_id is null from projects where id = '${id}'`), "t");
  const gone = house("Padam"); sql(`insert into tasks (user_id, project_id, title) values ('${uid}', '${gone}', 'x'); insert into media (user_id, project_id, kind, path) values ('${uid}', '${gone}', 'before', 'x'); delete from projects where id = '${gone}'`); assert.equal(sql(`select count(*) from activity where project_id = '${gone}'`), "0");
  ok("the history writes itself, cannot be changed by the app, and tasks are private");
}

// ------------------------------------------------------------ in the app
const browser = await chromium.launch(), ctx = await browser.newContext({ baseURL: APP, viewport: { width: 1280, height: 900 }, locale: "en-GB", timezoneId: "Asia/Kuala_Lumpur" }), page = await ctx.newPage(), problems = []; page.setDefaultTimeout(12_000); page.on("pageerror", (e) => problems.push(e.message));
const said = (t) => page.getByText(t).filter({ visible: true }).first().waitFor(), press = (n, s = page) => s.getByRole("button", { name: n, exact: true }).click(), box = page.getByRole("dialog"), gone = () => box.waitFor({ state: "hidden" });
const shot = async (n) => { if (SHOTS) { await page.waitForLoadState("networkidle"); await page.screenshot({ path: `${SHOTS}/${n}.png`, fullPage: true }); } };
await page.goto("/login"); await page.getByLabel("Email").fill("owner@example.com"); await page.getByLabel("Password").fill("kata-laluan-1"); await press("Log in"); await page.getByRole("heading", { name: "Dashboard" }).waitFor();
const block = (n) => page.getByRole("region", { name: n, exact: true });
{
  const plus = (n) => new Date(Date.now() + 288e5 + n * 864e5).toISOString().slice(0, 10), id = house("Contoh 360", { status: "Reno", address: "1 Jalan Contoh", agent_fee: 0, snp_fee: 0, mutual_fee: 0, reno_budget: 1000, agreement_end: plus(20) }), url = `/projek/${id}`;
  sql(`insert into staff (user_id, name) values ('${uid}', 'Aminah Contoh')`);
  await page.goto(`${url}/edit`); await page.getByLabel("Responsible person").selectOption("Aminah Contoh"); await press("Save project"); await page.waitForURL(url); await block("Property").getByText("Aminah Contoh").waitFor(); await block("Property").getByText("1 Jalan Contoh").waitFor();
  await press("Add expense"); await box.getByLabel("Amount").fill("900"); await press("Save expense", box); await gone(); await block("Warnings").getByText("Renovation budget is nearly used up").waitFor(); await block("Warnings").getByText("Agreement ends in 20 days").waitFor(); await block("Still to do").getByText("Attach 1 receipt").waitFor(); await block("Money and time").getByText("RM201,000").waitFor(); // 200,000 net + 900 paid + 100 of the budget left
  ok("the overview shows the person, the money, the warnings and what is still to do");
  await press("Add task"); await box.getByLabel("What has to be done").fill("Cat dinding ruang tamu"); await box.getByLabel("Given to").selectOption("Aminah Contoh"); await box.getByLabel("Due date").fill(plus(-2)); await press("Save task", box); await gone(); await block("Warnings").getByText("Task late: Cat dinding ruang tamu").waitFor(); await shot("p2-overview");
  await page.goto("/peringatan"); await block("Tasks due").getByRole("link", { name: /Cat dinding/ }).click(); await page.waitForURL(/tab=tugas/); await said("Late, was due"); await shot("p2-tugas");
  await press("Edit task: Cat dinding ruang tamu"); await box.getByLabel("Due date").fill(plus(5)); await press("Save task", box); await gone(); await page.reload(); await said(/^Aminah Contoh · Due/); await press("Mark as done: Cat dinding ruang tamu"); await said("Everything is done."); await page.getByText("Done (1)").click(); await press("Reopen: Cat dinding ruang tamu"); await said(/^Aminah Contoh · Due/); ok("a task is given to someone, warned about when late, changed, finished and reopened, and stays after a reload");
  await page.goto(url); await press("Update status"); await box.getByLabel("Status").selectOption("Untuk Dijual"); await press("Save status", box); await gone(); assert.equal(sql(`select status from projects where id = '${id}'`), "Untuk Dijual");
  await press("Update status"); await box.getByLabel("Status").selectOption("Terjual"); await box.getByLabel("Sale price").fill("310,000"); await box.getByLabel("Sold on").fill(plus(0)); await press("Save status", box); await gone(); await said("Booked profit"); await block("Warnings").waitFor({ state: "hidden" }); await block("Still to do").getByText("Mark the sale money as received in full").waitFor();
  await page.goto(`${url}?tab=sejarah`); await said("Status: For Sale → Sold"); await said("Sale price: empty → RM310,000"); await said("Responsible person: you → Aminah Contoh"); await said("Task reopened"); await shot("p2-sejarah");
  await page.goto(`${url}?tab=masa`); const events = await block("Timeline").getByRole("listitem").allInnerTexts(); assert.match(events[0], /Deal agreed/); assert.match(events.at(-1), /Coming up[\s\S]*Task due: Cat dinding/); await shot("p2-masa"); ok("the status changes from the overview, and the timeline and history show it");
  for (const [t, text] of [["perolehan", "Still owed to the owner"], ["undang", "Not uploaded"], ["kira", "Return on Al-Arf capital"], ["gambar", "Renovation spending"], ["jualan", "Sale money"], ["voucher", "Expenses covered by vouchers"], ["entah", "Quick actions"]]) { await page.goto(`${url}?tab=${t}`); await (t === "entah" ? page.getByRole("group", { name: text }) : page.getByText(text).first()).waitFor(); if (t !== "entah") await shot(`p2-${t}`); }
  await page.getByRole("navigation", { name: "Project sections" }).getByRole("link", { name: "Financials" }).click(); await page.getByRole("link", { name: "Expenses", exact: true }).click(); await page.getByTestId("spent").waitFor(); ok("every tab opens with its own content, and an unknown address shows the overview");

  const phone = await browser.newContext({ baseURL: APP, viewport: { width: 375, height: 812 }, storageState: await ctx.storageState(), deviceScaleFactor: 2, isMobile: true }), m = await phone.newPage();
  for (const t of ["", "perolehan", "kira", "undang", "masa", "gambar", "jualan", "tugas", "sejarah"]) { await m.goto(t ? `${url}?tab=${t}` : url); await m.waitForLoadState("networkidle"); const w = await m.evaluate(() => document.documentElement.scrollWidth); assert.ok(w <= 375, `${t} is ${w}px wide`); const seen = await m.getByRole("navigation", { name: "Project sections" }).locator("[aria-current]").evaluate((e) => { const b = e.getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth; }); assert.ok(seen, `the open tab is out of sight on ${t}`); if (SHOTS) await m.screenshot({ path: `${SHOTS}/p2-hp-${t || "overview"}.png`, fullPage: true }); }
  ok("every tab fits a phone, with the open tab in sight");
}
await browser.close(); assert.deepEqual(problems, []); console.log("Property good.");
