// Whole flow in a real browser, against an EMPTY local database (npx supabase db reset) and a running app.
//   APP_URL=http://localhost:3100 SHOTS_DIR=/tmp/shots node tests/e2e.mjs
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";

const { chromium, devices } = createRequire(import.meta.url)("playwright");
const APP = process.env.APP_URL ?? "http://localhost:3000", SHOTS = process.env.SHOTS_DIR;
const API = "http://127.0.0.1:54321", KEY = readFileSync(new URL("../.env.local", import.meta.url), "utf8").match(/PUBLISHABLE_KEY=(\S+)/)[1];
if (!/localhost|127\.0\.0\.1/.test(APP)) throw new Error("Refusing to create test records on a non-local app.");
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const sql = (q) => execFileSync("psql", ["postgresql://postgres:postgres@127.0.0.1:54322/postgres", "-v", "ON_ERROR_STOP=1", "-Atc", q]).toString().trim();
const tmp = mkdtempSync(`${tmpdir()}/alarf-`), ok = (m) => console.log("ok  ", m), problems = [];
const browser = await chromium.launch();
const watch = (page) => { page.on("pageerror", (e) => problems.push(`${page.url()} ${e.message}`)); page.on("console", (m) => m.type() === "error" && problems.push(`${page.url()} ${m.text()}`)); page.setDefaultTimeout(10_000); return page; };
const ctx = await browser.newContext({ baseURL: APP, viewport: { width: 1360, height: 900 }, deviceScaleFactor: SHOTS ? 2 : 1, permissions: ["clipboard-read", "clipboard-write"] });
let page = watch(await ctx.newPage());
const shot = async (name, full = false) => { if (SHOTS) { await page.waitForLoadState("networkidle"); await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: full }); } };
const said = (t) => page.getByText(t).filter({ visible: true }).first().waitFor();
const press = (name, scope = page) => scope.getByRole("button", { name, exact: true }).click();

// Drawn sample rooms, so the test needs no outside files.
const room = (after) => { const [wall, floor, trim, sofa] = after ? ["#e9dfcd", "#b98a5a", "#ffffff", "#2f5d62"] : ["#8f8a72", "#5e5648", "#6c6655", "#59493f"];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1200" width="1600" height="1200"><rect width="1600" height="1200" fill="${wall}"/><path d="M0 860h1600v340H0z" fill="${floor}"/><path d="M0 846h1600v18H0z" fill="${trim}"/>
  ${Array.from({ length: 9 }, (_, i) => `<path d="M${i * 200} 1200 ${500 + i * 75} 864" stroke="#0002" stroke-width="4"/>`).join("")}
  <rect x="180" y="190" width="420" height="430" fill="${trim}"/><rect x="204" y="214" width="372" height="382" fill="${after ? "#bfe3ee" : "#77806f"}"/><path d="M390 214v382M204 405h372" stroke="${trim}" stroke-width="16"/>
  ${after ? `<path d="M130 160h110v560H130zM540 160h110v560H540z" fill="#f7f3ea"/><path d="M1100 0v170" stroke="#333" stroke-width="6"/><path d="m1010 250 40-80h100l40 80z" fill="#ffb938"/><rect x="900" y="330" width="230" height="170" fill="#fff"/><path d="m920 480 60-90 50 60 30-30 50 60z" fill="#d98f5c"/><rect x="1170" y="330" width="150" height="170" fill="#fff"/><circle cx="1245" cy="415" r="45" fill="#2f5d62"/><ellipse cx="960" cy="1060" rx="560" ry="90" fill="#efe6d6"/><path d="M1400 960h110l-15-130h-80z" fill="#fff"/><path d="M1455 830c-120-80-110-220-60-290 20 100 40 130 60 200 10-90 50-170 110-190 10 120-20 220-110 280z" fill="#4e7d4a"/>`
    : `<path d="M760 0c40 200-30 260 30 420s-60 200-20 420" stroke="#5a5545" stroke-width="7" fill="none"/><path d="M1200 90c120-30 260 40 300 190s-120 160-220 90-160-250-80-280z" fill="#77725c"/><path d="M980 420l60 90-30 70 80 60" stroke="#4f4a3c" stroke-width="6" fill="none"/><rect x="1330" y="880" width="170" height="150" fill="#7a6146"/><rect x="1290" y="1000" width="130" height="110" fill="#8a6f51"/><path d="M204 214l200 180M420 596l150-160" stroke="#555c4e" stroke-width="5"/>`}
  <rect x="720" y="690" width="560" height="190" rx="40" fill="${sofa}"/><rect x="680" y="780" width="640" height="190" rx="36" fill="${sofa}"/><path d="M1000 790v90" stroke="#0004" stroke-width="5"/><path d="M730 970v40M1270 970v40" stroke="#2b221b" stroke-width="16"/></svg>`; };
const art = await browser.newPage({ viewport: { width: 1600, height: 1200 } });
for (const k of ["before", "after"]) { await art.setContent(`<style>body{margin:0}svg{display:block}</style>${room(k === "after")}`); await art.screenshot({ path: `${tmp}/${k}.png` }); }
await art.setViewportSize({ width: 600, height: 400 }); await art.setContent(`<style>body{margin:0}svg{display:block}</style><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 400" width="600" height="400"><path d="M60 260 300 60l240 200h-90L300 135 150 260z" fill="#00103a"/><path d="M60 300h480v40H60z" fill="#c4932f"/></svg>`); await art.screenshot({ path: `${tmp}/logo.png`, omitBackground: true });
await art.close();

// ------------------------------------------------------------ one account only
await page.goto("/projek"); await page.waitForURL(/\/login/);
await page.getByLabel("Email").fill("owner@example.com"); await page.getByLabel("Password").fill("pendek");
await press("Create account"); await said("Use at least 10 characters");
await page.getByLabel("Password").fill("kata-laluan-1"); await press("Create account");
await said("Start with your first project");
const second = await fetch(`${API}/auth/v1/signup`, { method: "POST", headers: { apikey: KEY, "content-type": "application/json" }, body: JSON.stringify({ email: "lain@example.com", password: "kata-laluan-2" }) });
assert.ok(!second.ok); ok("the first account is created and a second is refused");

// ------------------------------------------------------------ project 1: sold, with a new owner
await page.goto("/projek/baru");
await page.getByLabel("Project name").fill("Teres Taman Seri Bangi"); await page.getByLabel("Area").fill("Bangi"); await page.getByLabel("House type").selectOption("Teres 2 tingkat");
await page.getByLabel("Owner's net price").fill("dua ratus ribu"); await press("Save project"); await said("Owner's net price is not valid");
await page.getByLabel("Owner's net price").fill("RM 280,000"); await page.getByLabel("Deal date").fill("2026-02-10"); await page.getByLabel("Advertised from").fill("2026-02-20"); await page.getByLabel("Target price").fill("430000");
await page.getByLabel("House owner").selectOption("new"); await page.getByLabel("Owner name").fill("Pn. Contoh Satu"); await page.getByLabel("Owner phone").fill("012-000 0001");
await press("Save project"); await page.waitForURL(/\/projek\/[0-9a-f-]{36}$/); await said("Project 1");
const one = page.url();
ok("a project is saved with its owner; a price in words is refused");

await page.goto(`${one}?tab=belanja`);
const spend = async (amount, cat, to, file) => { await press("Record expense"); const d = page.getByRole("dialog"); await d.getByLabel("Amount").fill(amount); await d.getByLabel("Category").selectOption(cat); await d.getByLabel("Paid to").fill(to); if (file) await d.getByLabel("Receipt").setInputFiles(file); await press("Save expense", d); await d.waitFor({ state: "hidden" }); await page.getByText(to).first().waitFor(); };
await spend("32,500.50", "Renovasi", "Kontraktor Contoh", `${tmp}/before.png`); await spend("6,800", "Guaman", "Peguam Contoh"); await spend("5,600", "Duti setem", "LHDN");
await page.getByTestId("spent").getByText("RM44,900.50").waitFor();
const receipt = await page.getByRole("link", { name: "View receipt" }).getAttribute("href");
assert.equal((await fetch(receipt)).headers.get("content-type"), "image/jpeg");
await shot("belanja"); ok("expenses add up and the receipt opens");
await page.getByRole("button", { name: "Edit expense" }).last().click(); await page.getByRole("dialog").getByLabel("Amount").fill("32500"); await press("Save expense", page.getByRole("dialog"));
await page.getByTestId("spent").getByText("RM44,900", { exact: true }).waitFor(); ok("an expense is corrected");

await page.goto(`${one}?tab=gambar`);
for (const [k, l] of [["before", "before"], ["after", "after"]]) { await page.getByLabel(`Add ${l} photos`).setInputFiles(`${tmp}/${k}.png`); await page.getByRole("button", { name: `Choose ${l} photo` }).waitFor(); }
await page.getByLabel("Compare before and after").waitFor(); await shot("sebelum-selepas"); ok("before and after photos are compared");
writeFileSync(`${tmp}/nota.txt`, "x");
await page.getByLabel("Add before photos").setInputFiles(`${tmp}/nota.txt`); await said("The photos failed to upload"); ok("a file that is not a photo is refused");

await page.goto(`${one}?tab=video`);
await page.getByLabel("Video link").fill("http://x"); await press("Add link"); await said("The link is not valid");
await page.getByLabel("Video link").fill("https://www.tiktok.com/@contoh/video/123"); await press("Add link"); await page.getByRole("link", { name: "Open video" }).waitFor();
const clip = await browser.newPage(); // a real recording, made on the spot
const bytes = await clip.evaluate(() => new Promise((res) => { const c = document.createElement("canvas"); c.width = 320; c.height = 180; const g = c.getContext("2d"); let i = 0; const t = setInterval(() => { g.fillStyle = `hsl(${i++ * 9} 60% 50%)`; g.fillRect(0, 0, 320, 180); }, 40), r = new MediaRecorder(c.captureStream(25), { mimeType: "video/webm" }), parts = []; r.ondataavailable = (e) => parts.push(e.data); r.onstop = async () => { clearInterval(t); res([...new Uint8Array(await new Blob(parts).arrayBuffer())]); }; r.start(); setTimeout(() => r.stop(), 900); }));
await clip.close(); writeFileSync(`${tmp}/klip.webm`, Buffer.from(bytes));
await page.getByLabel("Video file").setInputFiles(`${tmp}/klip.webm`); await page.locator("video").waitFor();
await page.waitForFunction(() => document.querySelector("video").readyState >= 1); ok("a video link and an uploaded video both work");

// ------------------------------------------------------------ net price, agreement dates and documents
await page.goto(`${one}?tab=dokumen`); await page.getByLabel("Document type").selectOption("Power of attorney");
await page.getByLabel("Document file").setInputFiles(`${tmp}/nota.txt`); await press("Save document"); await said("Use a PDF or a photo");
writeFileSync(`${tmp}/PA contoh.pdf`, "%PDF-1.4\n%contoh\n"); await page.getByLabel("Document file").setInputFiles(`${tmp}/PA contoh.pdf`); await press("Save document");
const pa = await page.getByRole("link", { name: "PA contoh.pdf" }).getAttribute("href"); assert.equal((await fetch(pa)).headers.get("content-type"), "application/pdf"); assert.ok(!(await fetch(pa.replace(/\/object\/sign\/(.*)\?.*/, "/object/public/$1"))).ok); ok("a signed document is kept privately and opens");
const inDays = (n) => new Date(Date.now() + 288e5 + n * 864e5).toISOString().slice(0, 10), warn = page.getByRole("region", { name: "Agreements ending soon" });
await page.goto(`${one}/edit`); await page.getByLabel("Agreement ends").fill("2020-01-01"); await press("Save project"); await said("cannot end earlier than the deal date");
await page.getByLabel("Agreement ends").fill(inDays(61)); await page.getByLabel("Power of attorney ends").fill(inDays(7)); await press("Save project"); await page.waitForURL(one); const alarm = page.getByRole("region", { name: "Warnings" }); await alarm.getByText("Power of attorney ends in 7 days").waitFor(); assert.equal(await alarm.getByText(/ ends /).count(), 1); await alarm.getByText("No signing date for the mutual agreement and power of attorney").waitFor();
await said("Lowest sale price without a loss"); await said("RM324,900"); await shot("projek-belum-jual", true);
await page.goto("/"); await warn.getByText("Project 1, Teres Taman Seri Bangi").waitFor(); await shot("dashboard-amaran"); ok("an agreement about to end is flagged on the dashboard; the lowest safe price shows");
await page.goto(`${one}?tab=belanja`);
await press("Record expense"); { const d = page.getByRole("dialog"); await d.getByLabel("Amount").fill("5000"); await d.getByLabel("Category").selectOption("Bayaran kepada owner"); await d.getByLabel("Paid to").fill("Pn. Contoh Satu"); await press("Save expense", d); await d.waitFor({ state: "hidden" }); }
await said("Taken off the net price"); await said("No renovation budget yet"); await page.getByTestId("spent").getByText("RM49,900").waitFor(); await page.goto(`${one}?tab=kira`); await said("RM275,000"); await said("RM105,100");
await page.goto(`${one}?tab=belanja`); await page.getByRole("button", { name: "Edit expense" }).first().click(); await page.getByRole("dialog").getByLabel("This payment").selectOption("tidak"); await press("Save expense", page.getByRole("dialog")); await page.getByRole("dialog").waitFor({ state: "hidden" }); await page.goto(one); await said("RM100,100"); await said("RM329,900");
await page.goto(`${one}?tab=belanja`); await page.getByRole("button", { name: "Cancel this expense" }).first().click(); await page.getByRole("dialog").getByLabel("Reason for cancelling").fill("Test only"); await press("Cancel record", page.getByRole("dialog")); await said("Cancelled: Test only"); await page.getByTestId("spent").getByText("RM44,900", { exact: true }).waitFor(); ok("money paid to the owner comes off the net price, or counts as a cost when chosen");

// ------------------------------------------------------------ signing dates
await page.goto(one); await said("No signing date for the mutual agreement and power of attorney"); assert.equal(await page.getByText("The agreement and PA signing dates are missing").count(), 0);
const journey = page.getByRole("region", { name: "Project progress" }); assert.equal(await journey.getByRole("listitem").count(), 6); assert.equal(await journey.getByRole("button", { name: "Mark SPA" }).count(), 0);
await press("Mark Renovation finished", journey); await page.getByRole("dialog").getByLabel("Renovation finished on").fill("2026-02-01"); await press("Save date", page.getByRole("dialog")); await said("cannot finish earlier than the deal date");
await page.getByRole("dialog").getByLabel("Renovation finished on").fill("2026-06-01"); await press("Save date", page.getByRole("dialog")); await journey.getByText("1 Jun 2026").waitFor(); ok("signing and renovation are marked on the timeline before the sale");
await page.goto(`${one}/edit`); await page.getByLabel("Mutual agreement signed on").fill(inDays(62)); await press("Save project"); await said("The signing date cannot be later");
await page.getByLabel("Mutual agreement signed on").fill(inDays(-95)); await page.getByLabel("Power of attorney signed on").fill(inDays(-90)); await press("Save project"); await page.waitForURL(one);
await page.getByRole("region", { name: "Time unsold" }).getByText("95 days").waitFor(); await shot("sign", true); await page.goto("/"); await page.getByText("95 days").first().waitFor(); await shot("dashboard-sign", true); ok("days since signing show on the project and the dashboard while the house is unsold");

// ------------------------------------------------------------ payment vouchers
await page.goto(`${one}?tab=voucher`); const reno = page.getByRole("article", { name: /^Vouchers? .*Renovation/ });
{ await press("Create voucher", reno); const d = page.getByRole("dialog"); assert.equal(await d.getByLabel("Paid to").inputValue(), "Kontraktor Contoh");
  await d.getByLabel("Payee SSM or IC no.").fill("000000-X"); await d.getByLabel("Payee bank").fill("Bank Contoh"); await d.getByLabel("Payee account no.").fill("0000000002");
  await d.getByLabel("Amount of each payment").fill("10,000"); await d.getByLabel("Number of payments").fill("4"); await d.getByText("Too much").waitFor(); assert.ok(await d.getByRole("button", { name: "Create 4 vouchers" }).isDisabled());
  await d.getByLabel("Number of payments").fill("3"); assert.equal(await d.getByLabel("Payment 1 date").inputValue(), "");
  for (const i of [1, 2, 3]) { await d.getByLabel(`Payment ${i} date`).fill(`2026-0${i + 2}-05`); await d.getByLabel(`Payment ${i} reference`).fill(`RUJ${i}`); }
  await shot("voucher-borang"); await press("Create 3 vouchers", d); await d.waitFor({ state: "hidden" }); }
await page.getByTestId("vouchered").getByText("RM30,000").waitFor(); await reno.getByText("RM2,500 left").waitFor(); assert.equal(sql("select string_agg(no || ':' || paid_on, ' ' order by no) from vouchers"), "1:2026-03-05 2:2026-04-05 3:2026-05-05");
await page.getByLabel("Slip PV-0001").setInputFiles(`${tmp}/after.png`); await reno.getByRole("link", { name: "View slip" }).waitFor();
await press("Cancel PV-0003", reno); await page.getByRole("dialog").getByLabel("Reason for cancelling").fill("Wrong date"); await press("Cancel voucher", page.getByRole("dialog")); await reno.getByText("Cancelled: Wrong date").waitFor(); await reno.getByText("RM12,500 left").waitFor(); await shot("voucher", true);
const pdf = async (path) => { const r = await ctx.request.get(path); assert.equal(r.headers()["content-type"], "application/pdf"); return r.body(); };
writeFileSync(`${SHOTS ?? tmp}/voucher.pdf`, await pdf(`/voucher?projek=${one.split("/").pop()}`)); const anon = await fetch(`${APP}/voucher?projek=${one.split("/").pop()}`, { redirect: "manual" }); assert.ok(!anon.ok);
await page.goto(one); await page.getByText("RM44,900", { exact: true }).first().waitFor(); // vouchers never add to spending
await page.goto(`${one}?tab=belanja`); const lineOf = page.getByRole("listitem").filter({ hasText: "Kontraktor Contoh" });
await press("Cancel this expense", lineOf); await page.getByRole("dialog").getByLabel("Reason for cancelling").fill("x"); await press("Cancel record", page.getByRole("dialog")); await said("This expense has vouchers"); await press("Close", page.getByRole("dialog"));
await press("Edit expense", lineOf); await page.getByRole("dialog").getByLabel("Amount").fill("19000"); await press("Save expense", page.getByRole("dialog")); await said("cannot be less than the vouchers"); await press("Close", page.getByRole("dialog"));
const forbidden = (q, why) => assert.throws(() => execFileSync("psql", ["postgresql://postgres:postgres@127.0.0.1:54322/postgres", "-v", "ON_ERROR_STOP=1", "-Atc", `begin; select set_config('request.jwt.claims', json_build_object('sub', (select user_id from projects limit 1), 'role', 'authenticated')::text, true); set local role authenticated; ${q}; rollback;`], { stdio: "pipe" }), (e) => why.test(e.stderr.toString()));
forbidden("delete from vouchers", /permission denied/); forbidden("update vouchers set amount = 1", /permission denied/); forbidden("update vouchers set reference = 'x' where no = 3", /already_voided/);
forbidden("insert into vouchers (project_id, expense_id, paid_on, amount, payee, method, description) select project_id, id, '2026-01-01', amount, 'x', 'Tunai', 'x' from expenses where paid_to = 'Kontraktor Contoh'", /over_expense/); ok("vouchers split an expense, stay within it, print as a PDF, and can only be cancelled");

// ------------------------------------------------------------ staff and payslips
await page.goto("/staf"); await said("No staff yet"); await said("No logo yet");
await press("New staff"); let form = page.getByRole("dialog"); await form.getByLabel("Full name").fill("Staf Contoh Binti Ujian"); await form.getByLabel("IC no.").fill("000000-00-0000"); await form.getByLabel("Position").fill("Penyelia tapak"); await form.getByLabel("Monthly basic salary").fill("2,500"); await form.getByLabel("Bank", { exact: true }).fill("Bank Contoh"); await form.getByLabel("Bank account no.").fill("0000000002"); await form.getByLabel("EPF (KWSP) no.").fill("00000001"); await press("Save staff", form); await said("basic salary RM2,500");
await press("Create payslip"); form = page.getByRole("dialog"); await form.getByLabel("Other earnings, Allowance").fill("200"); await form.getByLabel("Other earnings, Commission").fill("1,000.50"); await form.getByLabel("Deductions, EPF (KWSP)").fill("abc"); await press("Create payslip", form); await said("The amount for EPF (KWSP) is not valid");
await form.getByLabel("Deductions, EPF (KWSP)").fill("407"); await form.getByLabel("Deductions, SOCSO (PERKESO)").fill("18.25"); await form.getByLabel("Employer contributions, Employer EPF").fill("481"); await form.getByTestId("net").getByText("RM3,275.25").waitFor(); await shot("payslip-borang"); await press("Create payslip", form); await page.getByText("RM3,275.25").first().waitFor(); await page.getByRole("dialog").waitFor({ state: "hidden" });
assert.equal(sql("select no || ':' || gross || ':' || deducted || ':' || net || ':' || jsonb_array_length(deductions) from payslips"), "1:3700.50:425.25:3275.25:2");
await press("Create payslip"); form = page.getByRole("dialog"); assert.equal(await form.getByLabel("Deductions, EPF (KWSP)").inputValue(), "407"); assert.equal(await form.getByLabel("Other earnings, Commission").inputValue(), ""); await form.getByText("Gross pay changed").waitFor(); await press("Create payslip", form); await page.getByRole("dialog").waitFor({ state: "hidden" }); await page.getByRole("link", { name: "PDF PS-0002" }).waitFor(); assert.equal(sql("select count(distinct month) from payslips"), "2");
await press("Edit Staf Contoh Binti Ujian"); await page.getByRole("dialog").getByLabel("Position").fill("Pengurus"); await press("Save staff", page.getByRole("dialog")); await said("Pengurus"); assert.equal(sql("select distinct position from payslips"), "Penyelia tapak");
await press("Cancel PS-0002"); await page.getByRole("dialog").getByLabel("Reason for cancelling").fill("Wrong amount"); await press("Cancel payslip", page.getByRole("dialog")); await said("Cancelled: Wrong amount"); await shot("staf", true);
forbidden("delete from payslips", /permission denied/); forbidden("update payslips set net = 1", /permission denied/); forbidden("update payslips set void_reason = 'x' where no = 2", /already_voided/); forbidden("delete from staff", /payslips_staff_id_fkey/);
forbidden("insert into payslips (staff_id, month, paid_on, method, basic) select staff_id, month, paid_on, method, 1 from payslips where no = 1", /payslip_once_a_month/); forbidden(`insert into payslips (staff_id, month, paid_on, method, basic, earnings) select staff_id, '2020-01-01', paid_on, method, 1, '[{"label":"x","amount":-5}]' from payslips where no = 1`, /payslip_bad_lines/);
ok("a payslip adds up, copies last month, keeps the staff details of the day, and can only be cancelled");

// ------------------------------------------------------------ expected costs
{
  const figure = async () => Number((await page.getByText("Projected profit", { exact: true }).last().locator("xpath=following-sibling::dd").innerText()).replace(/[^\d.−-]/g, "").replace("−", "-"));
  await page.goto(one); const was = await figure();
  await page.goto(`${one}/edit`); await page.getByLabel("Agent fees").fill("8,000"); await page.getByLabel("Lawyer fees for the S&P").fill("5,000"); await page.getByLabel("Lawyer fees for the mutual agreement and PA").fill("3,000"); await shot("kos-borang", true); await press("Save project"); await page.waitForURL(one);
  // 6,800 of legal fees is already recorded, so 8,000 + 8,000 leaves 8,000 + 1,200 to pay.
  assert.equal(await figure(), was - 9200); await page.goto(`${one}?tab=kira`); await said("Less outstanding costs, not paid yet"); await said("RM9,200"); await shot("kos", true);
  await page.goto(`${one}/edit`); for (const l of ["Agent fees", "Lawyer fees for the S&P", "Lawyer fees for the mutual agreement and PA"]) await page.getByLabel(l).fill(""); await press("Save project"); await page.waitForURL(one); assert.equal(await figure(), was);
  ok("expected agent and lawyer fees lower the estimate, less what is already recorded in Expenses");
}

// ------------------------------------------------------------ renovation budget
const setBudget = async (v) => { await page.goto(`${one}/edit`); await page.getByLabel("Renovation budget").fill(v); await press("Save project"); };
await setBudget("0"); await said("The renovation budget must be more than 0");
await setBudget("50,000"); await page.waitForURL(one); await page.goto(`${one}?tab=gambar`); await said("RM17,500 left"); await page.goto("/"); assert.equal(await page.getByRole("region", { name: "Renovation budgets to check" }).count(), 0);
await setBudget("40,000"); await page.waitForURL(one); await page.goto("/"); await said("81% used"); await shot("dashboard-bajet");
await setBudget("30,000"); await page.waitForURL(one); await said("Renovation is over budget"); await page.goto(`${one}?tab=belanja`); await said("RM32,500 of RM30,000 used (108%)"); await shot("bajet", true); ok("the renovation budget warns from 80% and when passed, and ignores legal fees");

// ------------------------------------------------------------ poster before and after the sale
await page.goto(`/poster?projek=${one.split("/").pop()}`); await page.locator("canvas[data-ready=true]").waitFor();
assert.doesNotMatch(await page.getByTestId("caption").innerText(), /sold|terjual/i); await said("This project is not sold yet");
await page.goto(`${one}/edit`); await page.getByLabel("Status").selectOption("Terjual"); await page.getByLabel("Sale price").fill("415000"); await page.getByLabel("Sold on").fill("2026-01-01"); await press("Save project"); await said("The sold date cannot be earlier");
await page.getByLabel("Sold on").fill("2026-06-24"); await page.getByLabel("Mutual agreement signed on").fill("2026-02-10"); await press("Save project"); await page.waitForURL(one); await said("RM90,100"); await said("200.7%"); await said("23 days"); await said("134 days"); assert.equal(await warn.count(), 0); assert.equal(await page.getByRole("region", { name: "Time unsold" }).count(), 0);
await shot("projek", true); ok("selling gives the profit, ROI and days: 415,000 − 280,000 − 44,900 = 90,100, on 44,900 paid out");

const steps = page.getByRole("region", { name: "Project progress" }); await steps.getByText("Payment pending").waitFor();
await page.goto("/"); await page.getByTestId("pending").getByText("RM90,100").waitFor(); await page.getByTestId("profit").getByText("RM0").waitFor(); await said("RM44,900"); await page.goto(one);
await press("Mark SPA", steps); await page.getByRole("dialog").getByLabel("SPA on").fill("2026-07-10"); await press("Save date", page.getByRole("dialog")); await steps.getByText("10 Jul 2026").waitFor(); await shot("jualan", true);
await press("Mark Money received", steps); await page.getByRole("dialog").getByLabel("Money received on").fill("2026-10-02"); await press("Save date", page.getByRole("dialog")); await steps.getByText("Paid in full").waitFor(); ok("profit is pending until the money is marked as received");
const zipOf = async (name, file) => { const [z] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name }).click()]); await z.saveAs(`${tmp}/${file}`); execFileSync("unzip", ["-tq", `${tmp}/${file}`]); return execFileSync("unzip", ["-Z1", `${tmp}/${file}`]).toString().trim().split("\n").sort(); };
const every = await zipOf(/Download files/, "semua.zip"); console.log(every.join("\n")); assert.equal(every.length, 8); assert.ok(every.some((f) => f.endsWith("Video/01.webm")));
assert.equal(execFileSync("unzip", ["-p", `${tmp}/semua.zip`, "*All vouchers.pdf"]).subarray(0, 5).toString(), "%PDF-");
const slim = await zipOf("Without videos", "tanpa.zip"); assert.equal(slim.length, 7); ok("every file of a project downloads as one ZIP, with or without video");

await page.goto("/tetapan"); await page.getByLabel("Logo", { exact: false }).first().setInputFiles(process.env.LOGO ?? `${tmp}/logo.png`); await page.getByLabel("Phone").fill("012-000 0000"); await page.getByLabel("Social media account").fill("@contohalarf");
await page.getByLabel("SSM no.").fill("202600000000 (0000000-X)"); await page.getByLabel("Address").fill("Kondominium Contoh Yang Panjang, Jalan Contoh Permai 2, Bandar Contoh, 56000 Cheras, Kuala Lumpur"); await page.getByLabel("Bank", { exact: true }).fill("Bank Contoh"); await page.getByLabel("Bank account no.").fill("0000000001");
await press("Save settings"); await said("Settings saved");
await page.goto("/"); const about = page.getByRole("region", { name: "About the company" });
for (const t of ["202600000000 (0000000-X)", "Bank Contoh", "Kondominium Contoh"]) await about.getByText(t).waitFor();
await press("Copy account number", about); assert.equal(await page.evaluate(() => navigator.clipboard.readText()), "0000000001"); writeFileSync(`${SHOTS ?? tmp}/voucher-penuh.pdf`, await pdf(`/voucher?id=${sql("select id from vouchers where no = 2")}`)); writeFileSync(`${SHOTS ?? tmp}/payslip.pdf`, await pdf(`/payslip?id=${sql("select id from payslips where no = 1")}`)); writeFileSync(`${SHOTS ?? tmp}/payslip-batal.pdf`, await pdf(`/payslip?id=${sql("select id from payslips where no = 2")}`)); ok("company details show in the headline and the account number copies");
await page.goto(`/poster?projek=${one.split("/").pop()}`); await page.locator("canvas[data-ready=true]").waitFor();
assert.match(await page.getByTestId("caption").innerText(), /23 days/);
for (const d of ["Split", "Band", "Full"]) for (const [s, w, h] of [["Post 4:5", 1080, 1350], ["Square", 1080, 1080], ["Story 9:16", 1080, 1920]]) {
  await press(d); await press(s);
  const [dl] = await Promise.all([page.waitForEvent("download"), press("Download")]), path = `${SHOTS ?? tmp}/${dl.suggestedFilename()}`; await dl.saveAs(path);
  const png = readFileSync(path); assert.equal(png.readUInt32BE(16), w); assert.equal(png.readUInt32BE(20), h);
}
await press("Split"); await press("Post 4:5"); await shot("poster");
const pixels = () => page.locator("canvas").evaluate((c) => c.toDataURL().length + c.toDataURL().slice(4000, 9000)), was = await pixels(), box = await page.locator("canvas").boundingBox();
await page.mouse.move(box.x + 60, box.y + 120); await page.mouse.down(); await page.mouse.move(box.x + 160, box.y + 120, { steps: 4 }); await page.mouse.up(); assert.notEqual(await pixels(), was);
await press("From signing"); assert.match(await page.getByTestId("caption").innerText(), /134 days/); await page.getByLabel("Show sale price").check(); assert.match(await page.getByTestId("caption").innerText(), /RM415,000/);
await press("Malay"); assert.match(await page.getByTestId("caption").innerText(), /TERJUAL!.*134 hari/s); await page.locator("canvas[data-ready=true]").waitFor(); await shot("poster-malay"); await press("English");
await press("Copy"); assert.match(await page.evaluate(() => navigator.clipboard.readText()), /Al-Arf Sdn\. Bhd\./); assert.doesNotMatch(await page.evaluate(() => navigator.clipboard.readText()), /0000000001|0000000-X|Kondominium/); ok("nine posters download at the right size; dragging, days and price choices work");

// ------------------------------------------------------------ videos
await page.getByRole("link", { name: "Video", exact: true }).click(); const film = page.locator("canvas[data-ready=true]"); await film.waitFor(); await page.locator('input[aria-label="Position in the video"]:not([max="1"]):enabled').waitFor(); await page.getByLabel("Position in the video").fill("3.2"); await page.waitForTimeout(200); await shot("video");
await page.getByLabel("Attach after photos").setInputFiles(`${tmp}/before.png`); await film.waitFor(); assert.equal(await page.getByRole("button", { name: "Use this after photo", pressed: true }).count(), 2);
await page.getByRole("button", { name: "Use this after photo" }).last().click(); await page.getByLabel("Opening words").fill("From this…");
await press("Make video"); await press("Cancel"); await page.getByRole("button", { name: "Make video" }).waitFor();
for (const [st, sz, h] of [["Light", "Square", 1080], ["Panels", "Post 4:5", 1350], ["Blueprint", "Story 9:16", 1920]]) {
  await press(st); await press(sz); const t0 = Date.now(); await press("Make video"); await page.getByRole("button", { name: "Download video" }).waitFor({ timeout: 90_000 });
  const [dl] = await Promise.all([page.waitForEvent("download"), press("Download video")]), path = `${SHOTS ?? tmp}/${dl.suggestedFilename()}`; await dl.saveAs(path);
  const [codec, w, height, length] = execFileSync("ffprobe", ["-v", "error", "-select_streams", "v", "-show_entries", "stream=codec_name,width,height,duration", "-of", "csv=p=0", path]).toString().trim().split(",");
  console.log(`     ${dl.suggestedFilename()} ${codec} ${length}s made in ${Math.round((Date.now() - t0) / 1000)}s`); assert.match(path, /\.mp4$/); assert.equal(codec, "h264"); assert.equal(+w, 1080); assert.equal(+height, h); assert.ok(Math.abs(length - (st === "Blueprint" ? 10 : 8.9)) < 0.1);
}
await press("Save to project"); await said("Video saved to the project"); await page.goto(`${one}?tab=video`); await said("project-1-blueprint-story.mp4"); ok("videos are made in three styles as real MP4 files, can be stopped, and save to the project");

// ------------------------------------------------------------ videos with clips and music
{
  const make = (...a) => execFileSync("ffmpeg", ["-v", "error", "-y", ...a]), size = (f) => `${tmp}/${f}`;
  // A tall red clip with a high tone, a wide blue one that turns green after 2 seconds, and a low song.
  // The tall one is stored on its side with a turn, as phones do: red on top, yellow below.
  make("-f", "lavfi", "-i", "color=c=yellow:s=640x720:r=30:d=5", "-f", "lavfi", "-i", "color=c=red:s=640x720:r=30:d=5", "-f", "lavfi", "-i", "sine=f=2000:d=5", "-filter_complex", "[0][1]hstack[v]", "-map", "[v]", "-map", "2:a", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", size("side.mp4"));
  make("-display_rotation", "90", "-i", size("side.mp4"), "-c", "copy", size("tall.mp4"));
  make("-f", "lavfi", "-i", "color=c=blue:s=1280x720:r=24:d=2", "-f", "lavfi", "-i", "color=c=green:s=1280x720:r=24:d=4", "-filter_complex", "[0][1]concat", "-c:v", "libx264", "-pix_fmt", "yuv420p", size("wide.mov"));
  make("-f", "lavfi", "-i", "sine=f=200:d=12", "-c:a", "libmp3lame", size("song.mp3")); writeFileSync(size("bad.mp4"), "not a video");
  await page.goto(`/poster?projek=${one.split("/").pop()}&jenis=video`); await page.locator("canvas[data-ready=true]").waitFor();
  await page.getByLabel("Attach clips").setInputFiles(size("bad.mp4")); await said("bad.mp4 could not be read");
  await page.getByLabel("Attach clips").setInputFiles([size("tall.mp4"), size("wide.mov")]); await page.getByLabel("Remove clip 3").waitFor();
  await page.getByLabel("Move 2 up").click(); await page.getByLabel("Words on 1").fill("Rumah ni kosong 3 tahun"); await page.getByLabel("Words on 3").fill("Dapur baru siap");
  await page.getByLabel("Start of 3").fill("2.5"); await page.getByLabel("Length of 3").fill("2"); await page.getByRole("checkbox", { name: "Show all of it" }).nth(1).check();
  await page.getByLabel("Attach a song").setInputFiles(size("song.mp3")); await page.getByLabel("Music volume").waitFor();
  await page.getByLabel("Turn sound on").click(); await page.waitForTimeout(900); await page.getByLabel("Position in the video").fill("1.5"); await page.waitForTimeout(500); await shot("video-clips");
  await press("Make video"); await page.getByRole("button", { name: "Download video" }).waitFor({ timeout: 90_000 });
  const [dl] = await Promise.all([page.waitForEvent("download"), press("Download video")]), path = `${SHOTS ?? tmp}/clips.mp4`; await dl.saveAs(path);
  const info = JSON.parse(execFileSync("ffprobe", ["-v", "error", "-show_streams", "-of", "json", path])).streams, long = 4 + 5.8 + 2 + 3.6;
  assert.deepEqual(info.map((x) => x.codec_name).sort(), ["aac", "h264"]); for (const x of info) assert.ok(Math.abs(x.duration - long) < 0.2, `${x.codec_name} ${x.duration}`);
  const dot = (t, y) => [...execFileSync("ffmpeg", ["-v", "error", "-ss", String(t), "-i", path, "-frames:v", "1", "-vf", `crop=8:8:536:${y},scale=1:1`, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"])];
  let [r, g, b] = dot(2, 300); assert.ok(r > 180 && g < 60 && b < 60, `first clip ${[r, g, b]}`);
  [r, g, b] = dot(2, 1010); assert.ok(r > 150 && g > 150 && b < 60, `a turned clip stands upright ${[r, g, b]}`);
  [r, g, b] = dot(11, 960); assert.ok(g > 90 && r < 60 && b < 60, `second clip starts where it was cut ${[r, g, b]}`);
  const level = (t, f) => { const e = spawnSync("ffmpeg", ["-hide_banner", "-ss", String(t), "-t", "1", "-i", path, "-vn", "-af", `bandpass=f=${f}:w=60,volumedetect`, "-f", "null", "-"]).stderr.toString(); return Number(/mean_volume: (\S+)/.exec(e)[1]); };
  assert.ok(level(2, 2000) > level(6, 2000) + 20, "the clip is heard only while it is on"); assert.ok(level(6, 200) > level(2, 200) + 8, "the song drops under the clip"); assert.ok(level(6, 200) > -40, "the song is heard");
  ok("clips are cut, ordered and captioned, with their own sound over a song that drops under it");
}

// ------------------------------------------------------------ the rest, added directly
const uid = sql("select id from auth.users");
sql(`insert into projects (user_id, no, name, area, status, deal_price, target_price, deal_date) values ('${uid}', null, 'Apartment Contoh dengan nama yang sangat panjang untuk semak susunan', 'Kajang', 'Reno', 150000, 235000, '2026-08-01'), ('${uid}', null, 'Semi-D Contoh', 'Nilai', 'Untuk Dijual', 390000, null, '2026-05-01');
  insert into projects (user_id, no, name, area, status, deal_price, sale_price, deal_date, listed_date, sold_date, paid_date) values ('${uid}', null, 'Flat Contoh', 'Seremban', 'Terjual', 90000, 84000, '2026-03-01', '2026-04-01', '2026-04-01', '2026-04-01');
  insert into expenses (user_id, project_id, spent_on, category, amount) select '${uid}', id, '2026-08-02', 'Bahan binaan', 10.10 from projects, generate_series(1, 1200) where no = 2;`);
assert.equal(sql("select spent from project_summary where no = 2"), "12120.00");
await page.goto("/"); await page.getByTestId("profit").getByText("RM84,100").waitFor(); await said("RM12,120"); await said("−RM6,000"); await shot("dashboard", true); ok("dashboard totals: a loss counts, estimates do not, 1,200 expenses are all counted");
await page.goto("/projek?tapis=terjual"); assert.equal(await page.locator("main a[href^='/projek/']:not([href='/projek/baru'], [href='/projek/kira'])").count(), 2);
await page.goto("/projek?tapis=belum"); assert.equal(await page.locator("main a[href^='/projek/']:not([href='/projek/baru'], [href='/projek/kira'])").count(), 2); await shot("projek-belum"); ok("sold and unsold filters");
await page.goto("/owner"); await page.getByLabel("Search owners").fill("0120000001"); await page.getByRole("link", { name: /Project 1/ }).waitFor(); await shot("owner"); await page.getByLabel("Search owners").fill("tiada"); await said("No owner matches"); ok("owner list, search and linked project");

// ------------------------------------------------------------ Excel
await page.goto("/tetapan"); await shot("tetapan");
const [xl] = await Promise.all([page.waitForEvent("download"), press("Download Excel")]), book = `${SHOTS ?? tmp}/rekod.xlsx`; await xl.saveAs(book); assert.match(xl.suggestedFilename(), /^al-arf-records-\d{4}-\d\d-\d\d\.xlsx$/);
const xml = (f) => execFileSync("unzip", ["-p", book, `xl/worksheets/${f}.xml`], { maxBuffer: 5e7 }).toString();
assert.equal((xml("sheet3").match(/<row /g) ?? []).length, 1205); assert.equal((xml("sheet2").match(/<row /g) ?? []).length, 5);
const signedOut = await fetch(`${APP}/eksport`, { redirect: "manual" }); assert.ok(!signedOut.ok && !signedOut.headers.get("content-type")?.includes("spreadsheet")); ok("the Excel file holds every project and all 1,204 expenses, the cancelled one included, and needs a login");

{
// ------------------------------------------------------------ finance
await page.goto("/kewangan?tahun=2026"); await said("No entries this year"); const slot = page.getByRole("dialog"), fresh = () => page.getByRole("button", { name: "New entry" }).first().click(), block = (n) => page.getByRole("region", { name: n, exact: true });
const enter = async (name, amount, more = async () => {}) => { await fresh(); await slot.getByLabel("Ledger").selectOption(name); await slot.getByLabel(/^(Amount|Total paid)/).fill(amount); await slot.getByLabel("Date").fill("2026-05-04"); await more(); await press("Save entry", slot); await slot.waitFor({ state: "hidden" }); };
await enter("Rental for premises", "1,200", async () => { await slot.getByText("Counts in full", { exact: false }).waitFor(); await slot.getByLabel("Paid to").fill("Tuan Rumah Contoh"); await slot.getByLabel("Receipt or invoice").setInputFiles(`${tmp}/logo.png`); await shot("kewangan-borang"); });
await enter("Entertainment", "300"); await enter("Zakat", "500"); await enter("Commission income", "5,000"); await enter("Loan received", "100,000", () => slot.getByLabel("Bank or lender").fill("Bank Contoh"));
await fresh(); await slot.getByLabel("Ledger").selectOption("Loan repayment"); await slot.getByLabel("Total paid").fill("2,400"); await slot.getByLabel("Date").fill("2026-06-04"); await slot.getByLabel(/^Interest or profit/).fill("2,400"); await slot.getByLabel("Bank or lender").fill("bank contoh"); await press("Save entry", slot); await said("The interest must be less than the amount paid"); await slot.getByLabel(/^Interest or profit/).fill("400"); await press("Save entry", slot); await slot.waitFor({ state: "hidden" });
await said("+RM100,000"); await page.getByText("No receipt yet").first().waitFor(); assert.equal(sql("select string_agg(ledger || amount || coalesce(tax, '-'), ' ' order by amount) from entries where on_date = '2026-06-04'"), "Loan interest or profit400.00full Loan repayment2000.00-"); await shot("kewangan", true);
await page.getByRole("link", { name: "Tax deductions" }).click(); await block("Can deduct").getByText("RM1,600").waitFor(); await block("Can deduct half").getByText("RM150 counts this year", { exact: false }).waitFor(); await block("Ask your accountant").getByText("RM500").first().waitFor();
const taxable = Number(sql(`select sum(sale_price - greatest(deal_price, advance) - (spent - advance)) + 5000 - 1750 - coalesce((select sum(gross + public.sum_lines(employer)) from payslips where voided_at is null and month between '2026-01-01' and '2026-12-31'), 0) from project_summary where status = 'Terjual' and sold_date between '2026-01-01' and '2026-12-31'`)); assert.equal(Number((await page.getByTestId("taxable").innerText()).replace(/[^\d.−-]/g, "").replace("−", "-")), taxable); await shot("kewangan-cukai", true);
await page.getByRole("link", { name: "Financing" }).click(); await block("Bank Contoh").getByText("98,000").waitFor(); await shot("kewangan-pinjaman");
await page.goto("/tetapan"); await page.getByLabel("Financial year starts in").selectOption("October"); await press("Save settings"); await said("Settings saved"); await page.goto("/kewangan?tahun=2026"); await said("1 Oct 2025 to 30 Sep 2026"); sql("update settings set fy_start = 1");
const paper = sql("select receipt_path from entries where receipt_path is not null"); await page.goto("/kewangan?tahun=2026"); const [zip] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /Download files \(1/ }).click()]); assert.match(zip.suggestedFilename(), /^al-arf-finance-2026-/);
const rent = page.getByRole("listitem").filter({ hasText: "Rental for premises" }); await rent.getByRole("button", { name: "Cancel this entry" }).click(); await slot.getByLabel("Reason for cancelling").fill("Wrong month"); await press("Cancel record", slot); await said("Cancelled: Wrong month"); assert.equal(sql(`select count(*) from storage.objects where name = '${paper}'`), "1");
ok("finance entries are sorted for tax, a loan instalment is split, and the balance adds up");
}

// ------------------------------------------------------------ reminders
{
  await page.getByRole("link", { name: /^Reminders/ }).click(); await page.getByRole("heading", { name: "Reminders" }).waitFor(); const receipts = page.getByRole("region", { name: "Receipts to attach" }); await receipts.getByText("Entertainment, RM300").waitFor();
  const count = async () => Number((await page.getByRole("link", { name: /^Reminders/ }).getAttribute("aria-label")).match(/\d+/)?.[0] ?? 0), before = await count(); assert.ok(before > 0);
  await receipts.getByRole("listitem").filter({ hasText: "Entertainment, RM300" }).getByRole("button", { name: "No receipt" }).click(); await said("You will not be reminded about this one again"); await receipts.getByText("Entertainment, RM300").waitFor({ state: "hidden" }); assert.equal(await count(), before - 1);
  ok("reminders list what is missing, and a receipt that never existed can be set aside");
  for (const f of ["sw.js", "manifest.webmanifest", "app-180.png", "app-192.png", "app-512.png"]) assert.equal((await fetch(`${APP}/${f}`, { redirect: "manual" })).status, 200, f);
  for (const h of [{}, { authorization: `Bearer ${"0".repeat(64)}` }]) assert.equal((await fetch(`${APP}/push`, { method: "POST", headers: h, redirect: "manual" })).status, 401);
  for (const [fn, body] of [["push_jobs", { given: "" }], ["push_forget", { given: "x", gone: [] }]]) { const r = await fetch(`${API}/rest/v1/rpc/${fn}`, { method: "POST", headers: { apikey: KEY, "content-type": "application/json" }, body: JSON.stringify(body) }); assert.ok(!(await r.text()).includes("private\"")); }
  for (const fn of ["reminder_data", "push_key", "push_test"]) assert.ok(!(await fetch(`${API}/rest/v1/rpc/${fn}`, { method: "POST", headers: { apikey: KEY, "content-type": "application/json" }, body: "{}" })).ok, fn);
  // A stand-in for Apple's and Google's push servers. The app must trust its certificate: NODE_EXTRA_CA_CERTS=$PUSH_CERT.
  if (process.env.PUSH_CERT) {
    const require = createRequire(import.meta.url), crypto = require("node:crypto"), got = []; let answer = 201;
    const server = require("node:https").createServer({ cert: readFileSync(process.env.PUSH_CERT), key: readFileSync(process.env.PUSH_KEY) }, (req, res) => { const parts = []; req.on("data", (x) => parts.push(x)); req.on("end", () => { got.push({ headers: req.headers, body: Buffer.concat(parts) }); res.writeHead(answer).end(); }); }); await new Promise((r) => server.listen(3443, r));
    const phone = crypto.createECDH("prime256v1"); phone.generateKeys(); const auth = crypto.randomBytes(16), sub = { endpoint: "https://localhost:3443/phone", keys: { p256dh: phone.getPublicKey("base64url"), auth: auth.toString("base64url") } };
    const full = await chromium.launch({ channel: "chromium" }), c2 = await full.newContext({ baseURL: APP, storageState: await ctx.storageState(), viewport: { width: 1360, height: 900 }, permissions: ["notifications"] }), p2 = watch(await c2.newPage());
    await p2.addInitScript((s) => { let on = null; const make = (o) => ({ ...s, options: o, toJSON: () => s, unsubscribe: async () => { on = null; return true; } }); PushManager.prototype.getSubscription = async () => on; PushManager.prototype.subscribe = async (o) => { window.__key = o.applicationServerKey.length; return (on = make(o)); }; }, sub);
    await p2.goto("/peringatan"); await p2.getByRole("button", { name: "Turn on notifications" }).click(); await p2.getByText("Reminders are on for this device").waitFor(); assert.equal(await p2.evaluate(() => window.__key), 65); assert.equal(sql("select count(*) from push_devices"), "1");
    const secret = sql("select secret from private.push"), send = async (test) => (await fetch(`${APP}/push`, { method: "POST", headers: { authorization: `Bearer ${secret}`, "content-type": "application/json" }, body: JSON.stringify({ test }) })).json();
    assert.deepEqual(await send(false), { sent: 1, failed: 0, gone: 0 }); const text = JSON.parse(require("http_ece").decrypt(got[0].body, { version: "aes128gcm", privateKey: phone, authSecret: auth.toString("base64url") }).toString());
    assert.match(got[0].headers.authorization, /^vapid t=.+, k=.+/); assert.equal(text.title, "Records to complete"); assert.match(text.body, /receipt/); assert.doesNotMatch(text.body, /RM/); assert.equal(text.url, "/peringatan");
    const cdp = await c2.newCDPSession(p2); let reg; cdp.on("ServiceWorker.workerRegistrationUpdated", (e) => { reg = e.registrations[0]?.registrationId ?? reg; }); await cdp.send("ServiceWorker.enable"); for (let i = 0; i < 50 && !reg; i++) await p2.waitForTimeout(50);
    await cdp.send("ServiceWorker.deliverPushMessage", { origin: APP, registrationId: reg, data: JSON.stringify(text) }); let shown = []; for (let i = 0; i < 50 && !shown.length; i++) { await p2.waitForTimeout(50); shown = await p2.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => `${n.title}|${n.body}|${n.data.url}`)); } assert.deepEqual(shown, [`${text.title}|${text.body}|/peringatan`]);
    if (SHOTS) await p2.screenshot({ path: `${SHOTS}/peringatan.png` });
    answer = 410; assert.deepEqual(await send(true), { sent: 0, failed: 0, gone: 1 }); assert.equal(sql("select count(*) from push_devices"), "0"); assert.equal(sql("select schedule from cron.job where jobname = 'nightly reminder'"), "0 14 * * *");
    await full.close(); server.close(); ok("the nightly message reaches a phone encrypted, shows there, and a phone that left is forgotten");
  }
}

// ------------------------------------------------------------ the renovating street
await page.goto("/"); await page.getByRole("button", { name: "Pause the renovation animation" }).click(); await page.getByRole("button", { name: "Play the renovation animation" }).waitFor();
const street = await page.evaluate(() => { const all = document.getAnimations().filter((a) => a instanceof CSSAnimation && a.effect.target.closest(".renovation")), box = document.querySelector(".renovation").getBoundingClientRect(), at = (t, q) => { all.forEach((a) => { a.currentTime = t; }); const r = document.querySelector(q).getBoundingClientRect(); return [Math.round(r.left - box.left), Math.round(r.right - box.right)]; };
  return { still: all.every((a) => a.playState === "paused"), start: at(1000, ".old .side"), half: at(9000, ".arrive-2 svg"), end: at(13000, ".arrive-2"), step: getComputedStyle(document.querySelector(".step-3")).opacity }; });
assert.deepEqual(street, { still: true, start: [0, 0], half: [0, 0], end: [0, 0], step: "1" }); ok("the street goes from run-down to finished, fills the card, and can be paused");

// ------------------------------------------------------------ yearly target
await page.goto("/?tahun=2026"); const year = page.getByRole("region", { name: "Profit in 2026" }); assert.match(await year.getByTestId("year-total").innerText(), /84,100/); await year.getByRole("button", { name: "Set a target" }).click(); await page.getByLabel("Profit you want this year").fill("lots"); await press("Save target"); await said("The target is not valid");
await page.getByLabel("Profit you want this year").fill("200,000"); await press("Save target"); await said("Target saved"); await year.getByText("42%").waitFor(); await year.getByText("RM115,900 to go", { exact: false }).or(year.getByText("RM115,900 short", { exact: false })).waitFor();
const april = year.getByRole("img", { name: /^April/ }); await april.focus(); await april.getByText("Flat Contoh").waitFor(); await year.scrollIntoViewIfNeeded(); await shot("sasaran"); await year.getByText("Show as a table").click(); await year.getByRole("row", { name: /Flat Contoh/ }).waitFor();
await year.getByRole("link", { name: "Next year" }).click(); await page.getByRole("region", { name: "Profit in 2027" }).waitFor(); assert.equal(await page.getByRole("meter").count(), 0); assert.equal(sql("select targets->>'2026' || company from settings"), "200000" + sql("select company from settings"));
ok("a yearly target is saved for its own year and shows how far there is to go");

// ------------------------------------------------------------ deal calculator
await page.goto("/projek"); await page.getByRole("link", { name: "Deal calculator" }).click(); await said("Enter the expected sale price to begin");
await page.getByLabel("Expected sale price").fill("300,000"); await page.getByLabel("Profit you want").fill("60,000"); await page.getByLabel(/^Renovation/).fill("50,000"); await page.getByLabel("Agent fees").fill("6,000"); await page.getByLabel("Lawyer fees for the S&P").fill("3,000"); await page.getByLabel("Lawyer fees for the mutual agreement and PA").fill("1,500");
assert.match(await page.getByTestId("max").innerText(), /174,500/); await page.getByLabel("Net price the owner asks for").fill("190k"); await said("Fix the amount that is not valid"); await page.getByLabel("Net price the owner asks for").fill("190,000"); await said("The owner asks for RM15,500 more than your limit."); await said("RM44,500"); await shot("kira", true);
await press("ROI"); await page.getByLabel("ROI you want").fill("100"); assert.match(await page.getByTestId("max").innerText(), /169,000/);
await page.getByRole("link", { name: "Start a project at RM190,000" }).click(); await page.waitForURL(/\/projek\/baru/); for (const [l, x] of [["Owner's net price", "190000"], ["Target price", "300000"], ["Renovation budget", "55000"], ["Agent fees", "6000"], ["Lawyer fees for the S&P", "3000"], ["Lawyer fees for the mutual agreement and PA", "1500"]]) assert.equal(await page.getByLabel(l).inputValue(), x);
ok("the deal calculator gives the highest net price and starts a project with the same figures");

// ------------------------------------------------------------ sale page
const pid = one.split("/").pop(), visitor = await browser.newContext({ baseURL: APP, viewport: { width: 1360, height: 900 }, deviceScaleFactor: SHOTS ? 2 : 1 });
sql(`update projects set address = 'ALAMAT RAHSIA 7', notes = 'NOTA RAHSIA' where id = '${pid}'`);
await page.goto(`${one}?tab=jualan`); await page.getByLabel("Price shown to buyers").fill("438,000"); await page.getByLabel("Bedrooms").fill("4"); await page.getByLabel("Bathrooms").fill("tiga"); await page.getByLabel("Open this page to anyone").check(); await press("Save sale page"); await said("Bathrooms is not valid");
await page.getByLabel("Bathrooms").fill("3"); await page.getByLabel("Size (sq ft)").fill("1,650"); await page.getByLabel("About this house").fill("Dapur dan bilik air baru.\nFreehold, dekat LRT."); await page.getByLabel("Open this page to anyone").uncheck(); await press("Save sale page"); await said("This page is closed");
const slug = sql("select slug from listings"), rpc = async () => (await fetch(`${API}/rest/v1/rpc/open_listing`, { method: "POST", headers: { apikey: KEY, "content-type": "application/json" }, body: JSON.stringify({ p_slug: slug }) })).text();
const afterPath = sql(`select path from media where project_id = '${pid}' and kind = 'after' order by created_at limit 1`), asVisitor = (path) => fetch(`${API}/storage/v1/object/authenticated/files/${path}`, { headers: { apikey: KEY } });
assert.equal(await rpc(), "null"); assert.equal((await fetch(`${APP}/unit/${slug}`)).status, 404); assert.ok(!(await asVisitor(afterPath)).ok);
await page.getByLabel("Open this page to anyone").check(); await press("Save sale page"); await said("Anyone with the link can see this page"); await shot("jualan-borang", true);
await press("Copy link"); assert.equal(await page.evaluate(() => navigator.clipboard.readText()), `${APP}/unit/${slug}`);
{
  const v = watch(await visitor.newPage()), was = sql(`select concat_ws(', ', 'status = ' || quote_literal(status), 'spa_date = ' || quote_nullable(spa_date), 'loan_date = ' || quote_nullable(loan_date), 'paid_date = ' || quote_nullable(paid_date)) from projects where id = '${pid}'`);
  // For sale while the page is checked; the sale itself is put back afterwards.
  sql(`update projects set status = 'Untuk Dijual', spa_date = null, loan_date = null, paid_date = null where id = '${pid}'`);
  await v.goto(`/unit/${slug}`); await v.getByRole("heading", { level: 1, name: "Teres Taman Seri Bangi" }).waitFor(); await v.getByText("RM438,000").first().waitFor(); await v.getByText("1,650 sq ft").waitFor(); await v.getByText("Freehold, dekat LRT.").waitFor();
  assert.ok((await v.locator("header img").evaluate((i) => i.decode().then(() => i.naturalWidth))) > 100);
  const wa = decodeURIComponent(await v.getByRole("link", { name: "WhatsApp us" }).first().getAttribute("href")); assert.match(wa, /wa\.me\/60120000000\?text=Hi, I am interested in Teres Taman Seri Bangi/); assert.ok(wa.includes(`/unit/${slug}`));
  if (SHOTS) await v.screenshot({ path: `${SHOTS}/unit.png`, fullPage: true });
  const html = (await v.content()) + (await rpc()); for (const secret of ["ALAMAT RAHSIA", "NOTA RAHSIA", "280000", "280,000", "deal_price", "Contoh Satu", "44,900", "44900"]) assert.ok(!html.includes(secret), `the sale page shows ${secret}`);
  const cover = await fetch(`${APP}/unit/${slug}/cover`); assert.equal(cover.headers.get("content-type"), "image/jpeg"); assert.ok((await cover.arrayBuffer()).byteLength > 1000); assert.match(html, /og:image" content="[^"]+\/cover"/);
  assert.ok((await asVisitor(afterPath)).ok); const kept = sql("select name from storage.objects where bucket_id = 'files' and name not in (select path from media where path is not null) and name not like '%/logo/%'").split("\n").filter(Boolean); assert.ok(kept.length > 0); for (const k of kept) assert.ok(!(await asVisitor(k)).ok, "a receipt or document can be opened by a visitor");
  // A photo taken off the page closes too.
  sql(`update listings set media = array_remove(media, (select id from media where path = '${afterPath}'))`); assert.ok(!(await asVisitor(afterPath)).ok);
  sql(`update listings set media = (select array_agg(id order by created_at) from media where project_id = '${pid}'), lang = 'ms'`); sql(`update projects set ${was} where id = '${pid}'`);
  await v.goto(`/unit/${slug}`); await v.getByText("Terjual").first().waitFor(); assert.ok(!(await v.content()).includes("438,000")); await v.goto("/"); await v.waitForURL(/\/login/); await v.close();
}
ok("a sale page opens to visitors with only the chosen details and photos, and closes again");

// ------------------------------------------------------------ phone
const phone = await browser.newContext({ ...devices["iPhone 13"], defaultBrowserType: undefined, baseURL: APP, storageState: await ctx.storageState() });
const desk = page; page = watch(await phone.newPage());
// Long names and many photos, as real houses have, must not push anything off the screen.
const LONG = "2.5 Storey Cluster Terrace House With A Very Long Name, Taman Contoh Setiawangsa Heights Phase Three", names = sql("select id || '|' || name from projects").split("\n").map((x) => x.split("|"));
sql(`update projects set name = '${LONG}'; update owners set name = '${LONG}'`);
const photo = sql("select path from media where kind = 'after' and path is not null limit 1");
sql(`insert into media (user_id, project_id, kind, path) select u.id, '${one.split("/").pop()}', k, '${photo}' from auth.users u, unnest(array['before', 'after']) k, generate_series(1, 30)`);
sql(`update listings set title = '${LONG}', lang = 'en', about = 'New kitchen and bathrooms. Freehold, near the LRT.', media = (select (array_agg(id order by created_at))[1:40] from media where project_id = '${pid}')`);
const cut = () => page.evaluate(() => [...document.querySelectorAll(".field, .btn, .chip, .panel, .tab, canvas, h1, h2, p, img")].filter((e) => { const b = e.getBoundingClientRect(); if (!b.width || (b.right <= innerWidth + 1 && b.left >= -1)) return false; for (let x = e.parentElement; x; x = x.parentElement) if (/auto|scroll/.test(getComputedStyle(x).overflowX)) return false; return true; }).map((e) => `${e.tagName}.${e.className} ${e.textContent.slice(0, 40)}`).slice(0, 4));
for (const [path, name] of [["/", "hp-dashboard"], ["/?tahun=2026", "hp-sasaran"], ["/projek", "hp-projek"], [`${one}?tab=belanja`, "hp-belanja"], [`${one}?tab=voucher`, "hp-voucher"], [`${one}?tab=gambar`, "hp-gambar"], [`${one}?tab=video`, "hp-video"], [`${one}?tab=dokumen`, "hp-dokumen"], [`${one}?tab=jualan`, "hp-jualan"], [`/unit/${slug}`, "hp-unit"], [one, "hp-ringkasan"], ...["perolehan", "kira", "undang", "masa", "tugas", "sejarah"].map((t) => [`${one}?tab=${t}`, `hp-tab-${t}`]), ["/projek/baru", "hp-borang"], ["/projek/kira", "hp-kira"], ["/kewangan?tahun=2026", "hp-kewangan"], ["/kewangan?tahun=2026&lihat=cukai", "hp-cukai"], ["/kewangan?lihat=pinjaman", "hp-pinjaman"], ["/peringatan", "hp-peringatan"], ["/owner", "hp-owner"], ["/staf", "hp-staf"], [`/poster?projek=${one.split("/").pop()}`, "hp-poster"], [`/poster?projek=${one.split("/").pop()}&jenis=video`, "hp-video-studio"], ["/tetapan", "hp-tetapan"]]) {
  await page.goto(path); const malay = (await page.locator("body").innerText()).match(/\b(tak|belum|dah|untuk|yang|daripada|harga|tarikh|belanja|untung|gambar|simpan|tambah|padam|jumlah|bayaran|terjual|projek|hari|gaji|voucher ini|kau|Renovasi|Guaman|Bahan|Tunai)\b.{0,30}/gi)?.filter((t) => !/^(yang|untuk) (sangat|semak|Panjang)/i.test(t)); assert.deepEqual(malay ?? [], [], `Malay left on ${path}`);
  if (name === "hp-sasaran") await page.getByRole("region", { name: "Profit in 2026" }).evaluate((e) => e.scrollIntoView());
  if (name === "hp-kira") { await page.getByLabel("Expected sale price").fill("1,300,000"); await page.getByLabel("Profit you want").fill("260,000"); await page.getByLabel(/^Renovation/).fill("150,000"); await page.getByLabel("Net price the owner asks for").fill("1,150,000"); await page.getByTestId("max").scrollIntoViewIfNeeded(); }
  if (name === "hp-unit") {
    await page.getByRole("button", { name: "Open photo 1", exact: true }).first().click(); const box = page.getByRole("dialog"); await box.getByText(/^1 \/ \d+$/).waitFor(); await box.getByRole("button", { name: "Next photo" }).click(); await box.getByText(/^2 \//).waitFor(); await shot("hp-unit-gambar");
    await page.keyboard.press("ArrowLeft"); await box.getByText(/^1 \//).waitFor(); await press("Close", box); await box.waitFor({ state: "hidden" });
  }
  if (name === "hp-video-studio") { const clip = `${tmp}/${"klip-panjang-".repeat(8)}.mp4`; writeFileSync(clip, readFileSync(`${tmp}/tall.mp4`)); await page.getByLabel("Attach clips").setInputFiles(clip); await page.getByLabel(/^Remove clip/).waitFor(); await page.getByLabel("Attach a song").setInputFiles(`${tmp}/song.mp3`); await page.getByLabel("Music volume").waitFor(); }
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${path} is wider than the phone`); assert.deepEqual(await cut(), [], `cut off on ${path}`); await shot(name, /voucher|poster|studio/.test(name));
}
for (const [id, name] of names) sql(`update projects set name = '${name.replaceAll("'", "''")}' where id = '${id}'`);
sql("delete from media where id not in (select distinct on (path, kind) id from media order by path, kind, created_at)");
page = desk; ok("nothing is wider than a phone screen, even with long names and 30 photos a side");

// ------------------------------------------------------------ privacy and deleting
for (const t of ["tasks", "activity", "push_devices", "entries", "listings", "projects", "owners", "documents", "vouchers", "voucher_counter", "staff", "payslips", "expenses", "project_summary", "sale_money", "duplicate_reviews"]) { const r = await fetch(`${API}/rest/v1/${t}?select=*`, { headers: { apikey: KEY } }); assert.ok(!r.ok, `${t} is readable without signing in`); }
assert.ok(!(await fetch(receipt.replace(/\/object\/sign\/(.*)\?.*/, "/object/public/$1"))).ok); ok("nothing can be read without signing in");
assert.equal(sql("select count(*) from storage.objects"), "9");
await page.goto(one); assert.equal(await page.getByRole("button", { name: "Delete project" }).count(), 0); await press("Archive project"); await press("Archive", page.getByRole("dialog")); await said("This project is archived"); await page.goto("/projek"); assert.equal(await page.getByRole("link", { name: /Project 1(?!\d)/ }).count(), 0); await page.getByRole("link", { name: /^Archived/ }).click(); await page.getByRole("link", { name: /Project 1 · Archived/ }).waitFor();
await page.goto(one); await press("Restore project"); await page.getByRole("button", { name: "Archive project" }).waitFor(); assert.equal(sql("select (select count(*) from storage.objects) || ':' || (select count(*) from vouchers) || ':' || (select last from voucher_counter)"), "9:3:3"); ok("a project with records is archived and restored, never deleted, and keeps its files");
{ const uid = sql("select id from auth.users limit 1"), empty = sql(`insert into projects (user_id, no, name, status, deal_price) values ('${uid}', null, 'Projek tersilap', 'Deal', 1000) returning id`).split("\n")[0]; await page.goto(`/projek/${empty}`); await press("Delete project"); await press("Delete", page.getByRole("dialog")); await page.waitForURL(/\/projek$/); await page.waitForTimeout(300); assert.equal(sql(`select count(*) from projects where id = '${empty}'`), "0"); await page.goto(`/projek/${empty}`); await said("Page not found"); ok("a mistaken project with no records can still be deleted"); }
await page.goto("/tetapan"); await press("Log out"); await page.waitForURL(/\/login/); await page.getByLabel("Email").fill("owner@example.com"); await page.getByLabel("Password").fill("salah-salah-1"); await page.getByLabel("Show characters").click(); assert.equal(await page.getByLabel("Password").getAttribute("type"), "text"); await page.getByLabel("Hide characters").click(); await press("Log in"); await said("Wrong email or password");
await page.getByLabel("Password").fill("kata-laluan-1"); await press("Log in"); await page.getByRole("heading", { name: "Dashboard" }).waitFor(); await page.getByRole("region", { name: "About the company" }).getByText("Fully owned by Ahmad Ikhwan Arif").waitFor(); ok("sign out and in; the company headline names the owner");

await browser.close();
const real = problems.filter((p) => !/404|409|status of 400/.test(p)); // the missing page, the kept expense and the wrong password, all on purpose
assert.deepEqual(real, []); console.log("All good.");
