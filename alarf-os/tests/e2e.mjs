// Whole flow in a real browser, against an EMPTY local database (npx supabase db reset) and a running app.
//   APP_URL=http://localhost:3100 SHOTS_DIR=/tmp/shots node tests/e2e.mjs
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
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
const said = (t) => page.getByText(t).first().waitFor();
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
await page.getByLabel("Email").fill("owner@example.com"); await page.getByLabel("Kata laluan").fill("pendek");
await press("Cipta akaun"); await said("Guna sekurang-kurangnya 10 aksara");
await page.getByLabel("Kata laluan").fill("kata-laluan-1"); await press("Cipta akaun");
await said("Mula dengan projek pertama");
const second = await fetch(`${API}/auth/v1/signup`, { method: "POST", headers: { apikey: KEY, "content-type": "application/json" }, body: JSON.stringify({ email: "lain@example.com", password: "kata-laluan-2" }) });
assert.ok(!second.ok); ok("the first account is created and a second is refused");

// ------------------------------------------------------------ project 1: sold, with a new owner
await page.goto("/projek/baru");
await page.getByLabel("Nama projek").fill("Teres Taman Seri Bangi"); await page.getByLabel("Kawasan").fill("Bangi"); await page.getByLabel("Jenis rumah").selectOption("Teres 2 tingkat");
await page.getByLabel("Harga bersih owner").fill("dua ratus ribu"); await press("Simpan projek"); await said("Harga bersih owner tak sah");
await page.getByLabel("Harga bersih owner").fill("RM 280,000"); await page.getByLabel("Tarikh deal").fill("2026-02-10"); await page.getByLabel("Tarikh mula iklan").fill("2026-02-20"); await page.getByLabel("Harga sasaran").fill("430000");
await page.getByLabel("Owner rumah").selectOption("new"); await page.getByLabel("Nama owner").fill("Pn. Contoh Satu"); await page.getByLabel("Telefon owner").fill("012-000 0001");
await press("Simpan projek"); await page.waitForURL(/\/projek\/[0-9a-f-]{36}$/); await said("Projek 1");
const one = page.url();
ok("a project is saved with its owner; a price in words is refused");

await page.goto(`${one}?tab=belanja`);
const spend = async (amount, cat, to, file) => { await press("Rekod belanja"); const d = page.getByRole("dialog"); await d.getByLabel("Jumlah").fill(amount); await d.getByLabel("Kategori").selectOption(cat); await d.getByLabel("Dibayar kepada").fill(to); if (file) await d.getByLabel("Resit").setInputFiles(file); await press("Simpan belanja", d); await d.waitFor({ state: "hidden" }); await page.getByText(to).first().waitFor(); };
await spend("32,500.50", "Renovasi", "Kontraktor Contoh", `${tmp}/before.png`); await spend("6,800", "Guaman", "Peguam Contoh"); await spend("5,600", "Duti setem", "LHDN");
await page.getByTestId("spent").getByText("RM44,900.50").waitFor();
const receipt = await page.getByRole("link", { name: "Lihat resit" }).getAttribute("href");
assert.equal((await fetch(receipt)).headers.get("content-type"), "image/jpeg");
await shot("belanja"); ok("expenses add up and the receipt opens");
await page.getByRole("button", { name: "Edit belanja" }).last().click(); await page.getByRole("dialog").getByLabel("Jumlah").fill("32500"); await press("Simpan belanja", page.getByRole("dialog"));
await page.getByTestId("spent").getByText("RM44,900", { exact: true }).waitFor(); ok("an expense is corrected");

await page.goto(`${one}?tab=gambar`);
for (const [k, l] of [["before", "sebelum"], ["after", "selepas"]]) { await page.getByLabel(`Tambah gambar ${l}`).setInputFiles(`${tmp}/${k}.png`); await page.getByRole("button", { name: `Pilih gambar ${l}` }).waitFor(); }
await page.getByLabel("Banding sebelum dan selepas").waitFor(); await shot("sebelum-selepas"); ok("before and after photos are compared");
writeFileSync(`${tmp}/nota.txt`, "x");
await page.getByLabel("Tambah gambar sebelum").setInputFiles(`${tmp}/nota.txt`); await said("Gambar gagal dimuat naik"); ok("a file that is not a photo is refused");

await page.goto(`${one}?tab=video`);
await page.getByLabel("Link video").fill("http://x"); await press("Tambah link"); await said("Link tak sah");
await page.getByLabel("Link video").fill("https://www.tiktok.com/@contoh/video/123"); await press("Tambah link"); await page.getByRole("link", { name: "Buka video" }).waitFor();
const clip = await browser.newPage(); // a real recording, made on the spot
const bytes = await clip.evaluate(() => new Promise((res) => { const c = document.createElement("canvas"); c.width = 320; c.height = 180; const g = c.getContext("2d"); let i = 0; const t = setInterval(() => { g.fillStyle = `hsl(${i++ * 9} 60% 50%)`; g.fillRect(0, 0, 320, 180); }, 40), r = new MediaRecorder(c.captureStream(25), { mimeType: "video/webm" }), parts = []; r.ondataavailable = (e) => parts.push(e.data); r.onstop = async () => { clearInterval(t); res([...new Uint8Array(await new Blob(parts).arrayBuffer())]); }; r.start(); setTimeout(() => r.stop(), 900); }));
await clip.close(); writeFileSync(`${tmp}/klip.webm`, Buffer.from(bytes));
await page.getByLabel("Fail video").setInputFiles(`${tmp}/klip.webm`); await page.locator("video").waitFor();
await page.waitForFunction(() => document.querySelector("video").readyState >= 1); ok("a video link and an uploaded video both work");

// ------------------------------------------------------------ net price, agreement dates and documents
await page.goto(`${one}?tab=dokumen`); await page.getByLabel("Jenis dokumen").selectOption("Power of attorney");
await page.getByLabel("Fail dokumen").setInputFiles(`${tmp}/nota.txt`); await press("Simpan dokumen"); await said("Guna fail PDF atau gambar");
writeFileSync(`${tmp}/PA contoh.pdf`, "%PDF-1.4\n%contoh\n"); await page.getByLabel("Fail dokumen").setInputFiles(`${tmp}/PA contoh.pdf`); await press("Simpan dokumen");
const pa = await page.getByRole("link", { name: "PA contoh.pdf" }).getAttribute("href"); assert.equal((await fetch(pa)).headers.get("content-type"), "application/pdf"); assert.ok(!(await fetch(pa.replace(/\/object\/sign\/(.*)\?.*/, "/object/public/$1"))).ok); ok("a signed document is kept privately and opens");
const inDays = (n) => new Date(Date.now() + 288e5 + n * 864e5).toISOString().slice(0, 10), warn = page.getByRole("region", { name: "Agreement hampir tamat" });
await page.goto(`${one}/edit`); await page.getByLabel("Agreement tamat").fill("2020-01-01"); await press("Simpan projek"); await said("tak boleh lebih awal daripada tarikh deal");
await page.getByLabel("Agreement tamat").fill(inDays(61)); await page.getByLabel("Power of attorney tamat").fill(inDays(7)); await press("Simpan projek"); await page.waitForURL(one); await warn.getByText("tamat dalam 7 hari").waitFor(); assert.equal(await warn.getByRole("link").count(), 1);
await said("Harga jual paling rendah tanpa rugi"); await said("RM324,900"); await shot("projek-belum-jual", true);
await page.goto("/"); await warn.getByText("Projek 1, Teres Taman Seri Bangi").waitFor(); await shot("dashboard-amaran"); ok("an agreement about to end is flagged on the dashboard; the lowest safe price shows");
await page.goto(`${one}?tab=belanja`);
await press("Rekod belanja"); { const d = page.getByRole("dialog"); await d.getByLabel("Jumlah").fill("5000"); await d.getByLabel("Kategori").selectOption("Bayaran kepada owner"); await d.getByLabel("Dibayar kepada").fill("Pn. Contoh Satu"); await press("Simpan belanja", d); await d.waitFor({ state: "hidden" }); }
await said("Ditolak daripada harga bersih"); await said("Belum ada bajet reno"); await page.getByTestId("spent").getByText("RM49,900").waitFor(); await page.goto(one); await said("RM275,000"); await said("RM105,100");
await page.goto(`${one}?tab=belanja`); await page.getByRole("button", { name: "Edit belanja" }).first().click(); await page.getByRole("dialog").getByLabel("Bayaran ini").selectOption("tidak"); await press("Simpan belanja", page.getByRole("dialog")); await page.getByRole("dialog").waitFor({ state: "hidden" }); await page.goto(one); await said("RM100,100"); await said("RM329,900");
await page.goto(`${one}?tab=belanja`); await page.getByRole("button", { name: "Padam belanja" }).first().click(); await press("Padam", page.getByRole("dialog")); await page.getByTestId("spent").getByText("RM44,900", { exact: true }).waitFor(); ok("money paid to the owner comes off the net price, or counts as a cost when chosen");

// ------------------------------------------------------------ signing dates
await page.goto(one); await said("Tarikh sign agreement dan PA belum diisi");
const journey = page.getByRole("region", { name: "Kemajuan projek" }); assert.equal(await journey.getByRole("listitem").count(), 6); assert.equal(await journey.getByRole("button", { name: "Tandakan SPA" }).count(), 0);
await press("Tandakan Siap renovation", journey); await page.getByRole("dialog").getByLabel("Tarikh Siap renovation").fill("2026-02-01"); await press("Simpan tarikh", page.getByRole("dialog")); await said("lebih awal daripada tarikh deal");
await page.getByRole("dialog").getByLabel("Tarikh Siap renovation").fill("2026-06-01"); await press("Simpan tarikh", page.getByRole("dialog")); await journey.getByText("1 Jun 2026").waitFor(); ok("signing and renovation are marked on the timeline before the sale");
await page.goto(`${one}/edit`); await page.getByLabel("Tarikh sign mutual agreement").fill(inDays(62)); await press("Simpan projek"); await said("Tarikh sign tak boleh lebih lewat");
await page.getByLabel("Tarikh sign mutual agreement").fill(inDays(-95)); await page.getByLabel("Tarikh sign power of attorney").fill(inDays(-90)); await press("Simpan projek"); await page.waitForURL(one);
await page.getByRole("region", { name: "Tempoh belum terjual" }).getByText("95 hari").waitFor(); await shot("sign", true); await page.goto("/"); await page.getByText("95 hari").first().waitFor(); await shot("dashboard-sign", true); ok("days since signing show on the project and the dashboard while the house is unsold");

// ------------------------------------------------------------ payment vouchers
await page.goto(`${one}?tab=voucher`); const reno = page.getByRole("article", { name: /Voucher Renovasi/ });
{ await press("Buat voucher", reno); const d = page.getByRole("dialog"); assert.equal(await d.getByLabel("Dibayar kepada").inputValue(), "Kontraktor Contoh");
  await d.getByLabel("No. SSM atau IC penerima").fill("000000-X"); await d.getByLabel("Bank penerima").fill("Bank Contoh"); await d.getByLabel("No. akaun penerima").fill("0000000002");
  await d.getByLabel("Jumlah setiap bayaran").fill("10,000"); await d.getByLabel("Berapa kali bayar").fill("4"); await d.getByText("Terlebih").waitFor(); assert.ok(await d.getByRole("button", { name: "Buat 4 voucher" }).isDisabled());
  await d.getByLabel("Berapa kali bayar").fill("3"); assert.equal(await d.getByLabel("Tarikh bayaran 1").inputValue(), "");
  for (const i of [1, 2, 3]) { await d.getByLabel(`Tarikh bayaran ${i}`).fill(`2026-0${i + 2}-05`); await d.getByLabel(`No. rujukan ${i}`).fill(`RUJ${i}`); }
  await shot("voucher-borang"); await press("Buat 3 voucher", d); await d.waitFor({ state: "hidden" }); }
await page.getByTestId("vouchered").getByText("RM30,000").waitFor(); await reno.getByText("baki RM2,500").waitFor(); assert.equal(sql("select string_agg(no || ':' || paid_on, ' ' order by no) from vouchers"), "1:2026-03-05 2:2026-04-05 3:2026-05-05");
await page.getByLabel("Slip PV-0001").setInputFiles(`${tmp}/after.png`); await reno.getByRole("link", { name: "Lihat slip" }).waitFor();
await press("Batalkan PV-0003", reno); await page.getByRole("dialog").getByLabel("Sebab dibatalkan").fill("Salah tarikh"); await press("Batalkan voucher", page.getByRole("dialog")); await reno.getByText("Dibatalkan: Salah tarikh").waitFor(); await reno.getByText("baki RM12,500").waitFor(); await shot("voucher", true);
const pdf = async (path) => { const r = await ctx.request.get(path); assert.equal(r.headers()["content-type"], "application/pdf"); return r.body(); };
writeFileSync(`${SHOTS ?? tmp}/voucher.pdf`, await pdf(`/voucher?projek=${one.split("/").pop()}`)); const anon = await fetch(`${APP}/voucher?projek=${one.split("/").pop()}`, { redirect: "manual" }); assert.ok(!anon.ok);
await page.goto(one); await page.getByText("RM44,900", { exact: true }).first().waitFor(); // vouchers never add to spending
await page.goto(`${one}?tab=belanja`); const lineOf = page.getByRole("listitem").filter({ hasText: "Kontraktor Contoh" });
await press("Padam belanja", lineOf); await press("Padam", page.getByRole("dialog")); await said("ada voucher");
await press("Edit belanja", lineOf); await page.getByRole("dialog").getByLabel("Jumlah").fill("19000"); await press("Simpan belanja", page.getByRole("dialog")); await said("tak boleh kurang daripada voucher"); await press("Tutup", page.getByRole("dialog"));
const forbidden = (q, why) => assert.throws(() => execFileSync("psql", ["postgresql://postgres:postgres@127.0.0.1:54322/postgres", "-v", "ON_ERROR_STOP=1", "-Atc", `begin; select set_config('request.jwt.claims', json_build_object('sub', (select user_id from projects limit 1), 'role', 'authenticated')::text, true); set local role authenticated; ${q}; rollback;`], { stdio: "pipe" }), (e) => why.test(e.stderr.toString()));
forbidden("delete from vouchers", /permission denied/); forbidden("update vouchers set amount = 1", /permission denied/); forbidden("update vouchers set reference = 'x' where no = 3", /already_voided/);
forbidden("insert into vouchers (project_id, expense_id, paid_on, amount, payee, method, description) select project_id, id, '2026-01-01', amount, 'x', 'Tunai', 'x' from expenses where paid_to = 'Kontraktor Contoh'", /over_expense/); ok("vouchers split an expense, stay within it, print as a PDF, and can only be cancelled");

// ------------------------------------------------------------ staff and payslips
await page.goto("/staf"); await said("Belum ada staf"); await said("Logo belum ada");
await press("Staf baru"); let form = page.getByRole("dialog"); await form.getByLabel("Nama penuh").fill("Staf Contoh Binti Ujian"); await form.getByLabel("No. IC").fill("000000-00-0000"); await form.getByLabel("Jawatan").fill("Penyelia tapak"); await form.getByLabel("Gaji pokok sebulan").fill("2,500"); await form.getByLabel("Bank", { exact: true }).fill("Bank Contoh"); await form.getByLabel("No. akaun bank").fill("0000000002"); await form.getByLabel("No. KWSP").fill("00000001"); await press("Simpan staf", form); await said("gaji pokok RM2,500");
await press("Buat payslip"); form = page.getByRole("dialog"); await form.getByLabel("Pendapatan lain, Elaun").fill("200"); await form.getByLabel("Pendapatan lain, Komisen").fill("1,000.50"); await form.getByLabel("Potongan, KWSP (EPF)").fill("abc"); await press("Buat payslip", form); await said("Jumlah KWSP (EPF) tak sah");
await form.getByLabel("Potongan, KWSP (EPF)").fill("407"); await form.getByLabel("Potongan, PERKESO (SOCSO)").fill("18.25"); await form.getByLabel("Caruman majikan, KWSP majikan").fill("481"); await form.getByTestId("net").getByText("RM3,275.25").waitFor(); await shot("payslip-borang"); await press("Buat payslip", form); await page.getByText("RM3,275.25").first().waitFor(); await page.getByRole("dialog").waitFor({ state: "hidden" });
assert.equal(sql("select no || ':' || gross || ':' || deducted || ':' || net || ':' || jsonb_array_length(deductions) from payslips"), "1:3700.50:425.25:3275.25:2");
await press("Buat payslip"); form = page.getByRole("dialog"); assert.equal(await form.getByLabel("Potongan, KWSP (EPF)").inputValue(), "407"); assert.equal(await form.getByLabel("Pendapatan lain, Komisen").inputValue(), ""); await form.getByText("Gaji kasar berubah").waitFor(); await press("Buat payslip", form); await page.getByRole("dialog").waitFor({ state: "hidden" }); await page.getByRole("link", { name: "PDF PS-0002" }).waitFor(); assert.equal(sql("select count(distinct month) from payslips"), "2");
await press("Edit Staf Contoh Binti Ujian"); await page.getByRole("dialog").getByLabel("Jawatan").fill("Pengurus"); await press("Simpan staf", page.getByRole("dialog")); await said("Pengurus"); assert.equal(sql("select distinct position from payslips"), "Penyelia tapak");
await press("Batalkan PS-0002"); await page.getByRole("dialog").getByLabel("Sebab dibatalkan").fill("Salah jumlah"); await press("Batalkan payslip", page.getByRole("dialog")); await said("Dibatalkan: Salah jumlah"); await shot("staf", true);
forbidden("delete from payslips", /permission denied/); forbidden("update payslips set net = 1", /permission denied/); forbidden("update payslips set void_reason = 'x' where no = 2", /already_voided/); forbidden("delete from staff", /payslips_staff_id_fkey/);
forbidden("insert into payslips (staff_id, month, paid_on, method, basic) select staff_id, month, paid_on, method, 1 from payslips where no = 1", /payslip_once_a_month/); forbidden(`insert into payslips (staff_id, month, paid_on, method, basic, earnings) select staff_id, '2020-01-01', paid_on, method, 1, '[{"label":"x","amount":-5}]' from payslips where no = 1`, /payslip_bad_lines/);
ok("a payslip adds up, copies last month, keeps the staff details of the day, and can only be cancelled");

// ------------------------------------------------------------ renovation budget
const setBudget = async (v) => { await page.goto(`${one}/edit`); await page.getByLabel("Bajet reno").fill(v); await press("Simpan projek"); };
await setBudget("0"); await said("Bajet reno mesti lebih daripada 0");
await setBudget("50,000"); await page.waitForURL(one); await said("Baki RM17,500"); await page.goto("/"); assert.equal(await page.getByRole("region", { name: "Bajet reno perlu perhatian" }).count(), 0);
await setBudget("40,000"); await page.waitForURL(one); await page.goto("/"); await said("dah guna 81%"); await shot("dashboard-bajet");
await setBudget("30,000"); await page.waitForURL(one); await said("Lebih bajet RM2,500"); await page.goto(`${one}?tab=belanja`); await said("RM32,500 daripada RM30,000 dah guna (108%)"); await shot("bajet", true); ok("the renovation budget warns from 80% and when passed, and ignores legal fees");

// ------------------------------------------------------------ poster before and after the sale
await page.goto(`/poster?projek=${one.split("/").pop()}`); await page.locator("canvas[data-ready=true]").waitFor();
assert.doesNotMatch(await page.getByTestId("caption").innerText(), /terjual/i); await said("Projek ini belum terjual");
await page.goto(`${one}/edit`); await page.getByLabel("Status").selectOption("Terjual"); await page.getByLabel("Harga jual").fill("415000"); await page.getByLabel("Tarikh terjual").fill("2026-01-01"); await press("Simpan projek"); await said("Tarikh terjual tak boleh lebih awal");
await page.getByLabel("Tarikh terjual").fill("2026-06-24"); await page.getByLabel("Tarikh sign mutual agreement").fill("2026-02-10"); await press("Simpan projek"); await page.waitForURL(one); await said("RM90,100"); await said("200.7%"); await said("23 hari"); await said("134 hari"); assert.equal(await warn.count(), 0); assert.equal(await page.getByRole("region", { name: "Tempoh belum terjual" }).count(), 0);
await shot("projek", true); ok("selling gives the profit, ROI and days: 415,000 − 280,000 − 44,900 = 90,100, on 44,900 paid out");

const steps = page.getByRole("region", { name: "Kemajuan projek" }); await steps.getByText("Duit belum masuk").waitFor();
await page.goto("/"); await page.getByTestId("pending").getByText("RM90,100").waitFor(); await page.getByTestId("profit").getByText("RM0").waitFor(); await said("RM44,900"); await page.goto(one);
await press("Tandakan SPA", steps); await page.getByRole("dialog").getByLabel("Tarikh SPA").fill("2026-07-10"); await press("Simpan tarikh", page.getByRole("dialog")); await steps.getByText("10 Jul 2026").waitFor(); await shot("jualan", true);
await press("Tandakan Duit masuk", steps); await page.getByRole("dialog").getByLabel("Tarikh Duit masuk").fill("2026-10-02"); await press("Simpan tarikh", page.getByRole("dialog")); await steps.getByText("Duit dah masuk").waitFor(); ok("profit is pending until the money is marked as received");
const zipOf = async (name, file) => { const [z] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name }).click()]); await z.saveAs(`${tmp}/${file}`); execFileSync("unzip", ["-tq", `${tmp}/${file}`]); return execFileSync("unzip", ["-Z1", `${tmp}/${file}`]).toString().trim().split("\n").sort(); };
const every = await zipOf(/Muat turun \d+ fail/, "semua.zip"); console.log(every.join("\n")); assert.equal(every.length, 8); assert.ok(every.some((f) => f.endsWith("Video/01.webm")));
assert.equal(execFileSync("unzip", ["-p", `${tmp}/semua.zip`, "*Semua voucher.pdf"]).subarray(0, 5).toString(), "%PDF-");
const slim = await zipOf("Tanpa video", "tanpa.zip"); assert.equal(slim.length, 7); ok("every file of a project downloads as one ZIP, with or without video");

await page.goto("/tetapan"); await page.getByLabel("Logo", { exact: false }).first().setInputFiles(process.env.LOGO ?? `${tmp}/logo.png`); await page.getByLabel("Telefon").fill("012-000 0000"); await page.getByLabel("Akaun medsos").fill("@contohalarf");
await page.getByLabel("No. SSM").fill("202600000000 (0000000-X)"); await page.getByLabel("Alamat").fill("Kondominium Contoh Yang Panjang, Jalan Contoh Permai 2, Bandar Contoh, 56000 Cheras, Kuala Lumpur"); await page.getByLabel("Bank", { exact: true }).fill("Bank Contoh"); await page.getByLabel("No. akaun bank").fill("0000000001");
await press("Simpan tetapan"); await said("Tetapan disimpan");
await page.goto("/"); const about = page.getByRole("region", { name: "About the company" });
for (const t of ["202600000000 (0000000-X)", "Bank Contoh", "Kondominium Contoh"]) await about.getByText(t).waitFor();
await press("Copy account number", about); assert.equal(await page.evaluate(() => navigator.clipboard.readText()), "0000000001"); writeFileSync(`${SHOTS ?? tmp}/voucher-penuh.pdf`, await pdf(`/voucher?id=${sql("select id from vouchers where no = 2")}`)); writeFileSync(`${SHOTS ?? tmp}/payslip.pdf`, await pdf(`/payslip?id=${sql("select id from payslips where no = 1")}`)); writeFileSync(`${SHOTS ?? tmp}/payslip-batal.pdf`, await pdf(`/payslip?id=${sql("select id from payslips where no = 2")}`)); ok("company details show in the headline and the account number copies");
await page.goto(`/poster?projek=${one.split("/").pop()}`); await page.locator("canvas[data-ready=true]").waitFor();
assert.match(await page.getByTestId("caption").innerText(), /23 hari/);
for (const d of ["Belah", "Jalur", "Penuh"]) for (const [s, w, h] of [["Post 4:5", 1080, 1350], ["Segi empat", 1080, 1080], ["Story 9:16", 1080, 1920]]) {
  await press(d); await press(s);
  const [dl] = await Promise.all([page.waitForEvent("download"), press("Muat turun")]), path = `${SHOTS ?? tmp}/${dl.suggestedFilename()}`; await dl.saveAs(path);
  const png = readFileSync(path); assert.equal(png.readUInt32BE(16), w); assert.equal(png.readUInt32BE(20), h);
}
await press("Belah"); await press("Post 4:5"); await shot("poster");
const pixels = () => page.locator("canvas").evaluate((c) => c.toDataURL().length + c.toDataURL().slice(4000, 9000)), was = await pixels(), box = await page.locator("canvas").boundingBox();
await page.mouse.move(box.x + 60, box.y + 120); await page.mouse.down(); await page.mouse.move(box.x + 160, box.y + 120, { steps: 4 }); await page.mouse.up(); assert.notEqual(await pixels(), was);
await press("Dari sign"); assert.match(await page.getByTestId("caption").innerText(), /134 hari/); await page.getByLabel("Tunjuk harga jual").check(); assert.match(await page.getByTestId("caption").innerText(), /RM415,000/);
await press("Salin"); assert.match(await page.evaluate(() => navigator.clipboard.readText()), /Al-Arf Sdn\. Bhd\./); assert.doesNotMatch(await page.evaluate(() => navigator.clipboard.readText()), /0000000001|0000000-X|Kondominium/); ok("nine posters download at the right size; dragging, days and price choices work");

// ------------------------------------------------------------ the rest, added directly
const uid = sql("select id from auth.users");
sql(`insert into projects (user_id, no, name, area, status, deal_price, target_price, deal_date) values ('${uid}', null, 'Apartment Contoh dengan nama yang sangat panjang untuk semak susunan', 'Kajang', 'Reno', 150000, 235000, '2026-08-01'), ('${uid}', null, 'Semi-D Contoh', 'Nilai', 'Untuk Dijual', 390000, null, '2026-05-01');
  insert into projects (user_id, no, name, area, status, deal_price, sale_price, deal_date, listed_date, sold_date, paid_date) values ('${uid}', null, 'Flat Contoh', 'Seremban', 'Terjual', 90000, 84000, '2026-03-01', '2026-04-01', '2026-04-01', '2026-04-01');
  insert into expenses (user_id, project_id, spent_on, category, amount) select '${uid}', id, '2026-08-02', 'Bahan binaan', 10.10 from projects, generate_series(1, 1200) where no = 2;`);
assert.equal(sql("select spent from project_summary where no = 2"), "12120.00");
await page.goto("/"); await page.getByTestId("profit").getByText("RM84,100").waitFor(); await said("RM12,120"); await said("−RM6,000"); await shot("dashboard", true); ok("dashboard totals: a loss counts, estimates do not, 1,200 expenses are all counted");
await page.goto("/projek?tapis=terjual"); assert.equal(await page.locator("main a[href^='/projek/']:not([href='/projek/baru'])").count(), 2);
await page.goto("/projek?tapis=belum"); assert.equal(await page.locator("main a[href^='/projek/']:not([href='/projek/baru'])").count(), 2); await shot("projek-belum"); ok("sold and unsold filters");
await page.goto("/owner"); await page.getByLabel("Cari owner").fill("0120000001"); await page.getByRole("link", { name: /Projek 1/ }).waitFor(); await shot("owner"); await page.getByLabel("Cari owner").fill("tiada"); await said("Tiada owner yang sepadan"); ok("owner list, search and linked project");

// ------------------------------------------------------------ Excel
await page.goto("/tetapan"); await shot("tetapan");
const [xl] = await Promise.all([page.waitForEvent("download"), press("Muat turun Excel")]), book = `${SHOTS ?? tmp}/rekod.xlsx`; await xl.saveAs(book); assert.match(xl.suggestedFilename(), /^al-arf-rekod-\d{4}-\d\d-\d\d\.xlsx$/);
const xml = (f) => execFileSync("unzip", ["-p", book, `xl/worksheets/${f}.xml`], { maxBuffer: 5e7 }).toString();
assert.equal((xml("sheet3").match(/<row /g) ?? []).length, 1204); assert.equal((xml("sheet2").match(/<row /g) ?? []).length, 5);
const signedOut = await fetch(`${APP}/eksport`, { redirect: "manual" }); assert.ok(!signedOut.ok && !signedOut.headers.get("content-type")?.includes("spreadsheet")); ok("the Excel file holds every project and all 1,203 expenses, and needs a login");

// ------------------------------------------------------------ phone
const phone = await browser.newContext({ ...devices["iPhone 13"], defaultBrowserType: undefined, baseURL: APP, storageState: await ctx.storageState() });
const desk = page; page = watch(await phone.newPage());
for (const [path, name] of [["/", "hp-dashboard"], ["/projek", "hp-projek"], [`${one}?tab=belanja`, "hp-belanja"], [`${one}?tab=voucher`, "hp-voucher"], [`${one}?tab=gambar`, "hp-gambar"], [`${one}?tab=video`, "hp-video"], [`${one}?tab=dokumen`, "hp-dokumen"], [one, "hp-ringkasan"], ["/projek/baru", "hp-borang"], ["/owner", "hp-owner"], ["/staf", "hp-staf"], [`/poster?projek=${one.split("/").pop()}`, "hp-poster"], ["/tetapan", "hp-tetapan"]]) {
  await page.goto(path); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${path} is wider than the phone`); await shot(name, name === "hp-voucher");
}
page = desk; ok("nothing is wider than a phone screen");

// ------------------------------------------------------------ privacy and deleting
for (const t of ["projects", "owners", "documents", "vouchers", "voucher_counter", "staff", "payslips", "expenses", "project_summary"]) { const r = await fetch(`${API}/rest/v1/${t}?select=*`, { headers: { apikey: KEY } }); assert.ok(!r.ok, `${t} is readable without signing in`); }
assert.ok(!(await fetch(receipt.replace(/\/object\/sign\/(.*)\?.*/, "/object/public/$1"))).ok); ok("nothing can be read without signing in");
assert.equal(sql("select count(*) from storage.objects"), "7");
await page.goto(one); await press("Padam projek"); await press("Padam", page.getByRole("dialog")); await page.waitForURL(/\/projek$/); await page.waitForTimeout(300);
assert.equal(sql("select count(*) from storage.objects where name not like '%/logo/%'"), "0"); assert.equal(sql("select count(*) from storage.objects"), "1"); assert.equal(sql("select count(*) from owners"), "1"); assert.equal(sql("select (select count(*) from vouchers) || ':' || (select last from voucher_counter)"), "0:3"); ok("deleting a project removes its files and keeps the owner");
await page.goto(one); await said("Tak jumpa halaman ini");
await page.goto("/tetapan"); await press("Log keluar"); await page.waitForURL(/\/login/); await page.getByLabel("Email").fill("owner@example.com"); await page.getByLabel("Kata laluan").fill("salah-salah-1"); await page.getByLabel("Tunjukkan aksara").click(); assert.equal(await page.getByLabel("Kata laluan").getAttribute("type"), "text"); await page.getByLabel("Sembunyikan aksara").click(); await press("Log masuk"); await said("Email atau kata laluan salah");
await page.getByLabel("Kata laluan").fill("kata-laluan-1"); await press("Log masuk"); await page.getByRole("heading", { name: "Dashboard" }).waitFor(); await page.getByRole("region", { name: "About the company" }).getByText("Fully owned by Ahmad Ikhwan Arif").waitFor(); ok("sign out and in; the company headline names the owner");

await browser.close();
const real = problems.filter((p) => !/404|409|status of 400/.test(p)); // the missing page, the kept expense and the wrong password, all on purpose
assert.deepEqual(real, []); console.log("All good.");
