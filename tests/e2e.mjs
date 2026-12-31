// This file plays the part of Telegram, Claude and WhatsApp. Start the app with:
//   NAPIC_DATA_URL=http://127.0.0.1:3997 TELEGRAM_API_URL=http://127.0.0.1:3999 ANTHROPIC_BASE_URL=http://127.0.0.1:3998 ANTHROPIC_API_KEY=test
//   WHATSAPP_API_URL=http://127.0.0.1:3998/messages WHATSAPP_API_KEY=test WHATSAPP_KEY_HEADER=D360-API-KEY
// End-to-end run against a FRESH local Supabase (supabase db reset) and a running app.
//   APP_URL=http://localhost:3000 MAIL_URL=http://127.0.0.1:54324 node tests/e2e.mjs
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";

const { chromium } = createRequire(import.meta.url)("playwright");
const APP = process.env.APP_URL ?? "http://localhost:3000";
const MAIL = process.env.MAIL_URL ?? "http://127.0.0.1:54324";
const SHOTS = process.env.SHOTS_DIR;
if (!/localhost|127\.0\.0\.1/.test(APP)) throw new Error("Refusing to create test records on a non-local app.");
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

const browser = await chromium.launch();
const problems = [];
const ok = (m) => console.log("ok  ", m);
async function newPage(state, options = {}) {
  const ctx = await browser.newContext({ baseURL: APP, storageState: state, viewport: { width: 1360, height: 900 }, permissions: ["clipboard-read", "clipboard-write"], ...options });
  ctx.setDefaultTimeout(12_000);
  await ctx.route("https://wa.me/**", (r) => r.fulfill({ body: "whatsapp" }));
  const page = await ctx.newPage();
  page.on("pageerror", (e) => problems.push(`${page.url()} ${e.message}`));
  page.on("console", (m) => m.type() === "error" && problems.push(`${page.url()} ${m.text()}`));
  return page;
}
const shot = (page, name) => SHOTS && page.screenshot({ path: `${SHOTS}/${name}.png` });
const toast = (page, text) => page.getByText(text).first().waitFor();
const klDay = (n) => new Date(Date.now() + 288e5 + n * 864e5).toISOString().slice(0, 10);

// ------------------------------------------------------------ first run
const EMAIL = "owner@example.com";
let page = await newPage();
await page.goto("/leads?status=New");
assert.match(page.url(), /\/login\?next=/);
await page.getByLabel("Full name").fill("Ahmad Ikhwan Arif");
await page.getByLabel("Email").fill(EMAIL);
await page.getByLabel("Password").fill("short");
await page.getByRole("button", { name: "Create account" }).click();
await page.getByText("Use at least 10 characters").waitFor();
await page.getByLabel("Password").fill("first-password-1");
await page.getByRole("button", { name: "Create account" }).click();
await page.waitForURL(/\/leads\?status=New/);
ok("signed-out visitor is sent to login, owner account created, returned to the page asked for");
await page.goto("/dashboard");
await page.getByText("Nothing scheduled").waitFor();
await shot(page, "dashboard-empty");
const state = await page.context().storageState();

// ------------------------------------------------------------ settings, then properties and leads side by side
await page.goto("/settings");
await page.getByLabel("Agency").fill("Test Realty");
await page.getByLabel("REN number").fill("REN 00000");
await page.getByLabel("Phone number").fill("012-000 0000");
await page.getByRole("button", { name: "Save settings" }).click();
await toast(page, "Settings saved");
ok("settings saved");

async function propertyFlow() {
  const p = await newPage(state);
  await p.goto("/properties/new");
  await p.getByRole("button", { name: "Save property" }).click();
  await p.getByText("Asking price is required for a sale listing").waitFor();
  const photo = async (color) => Buffer.from((await p.evaluate((c) => {
    const k = document.createElement("canvas"); k.width = 2400; k.height = 1600; const x = k.getContext("2d");
    x.fillStyle = c; x.fillRect(0, 0, 2400, 1600); x.fillStyle = "#ffffff88"; x.fillRect(600, 500, 1200, 1100); return k.toDataURL("image/png");
  }, color)).split(",")[1], "base64");
  await p.getByLabel("Property title").fill("Residensi Harmoni corner unit");
  await p.getByLabel("Property category").selectOption("Condominium");
  await p.getByLabel("Asking price").fill("650,000");
  await p.getByRole("button", { name: /Estimate/ }).click();
  assert.equal(await p.getByLabel("Estimated monthly installment").inputValue(), "2590.23");
  await p.getByLabel("Project name").fill("Residensi Harmoni");
  await p.getByLabel("Area", { exact: false }).first().fill("Cheras");
  await p.getByLabel("State").selectOption("Kuala Lumpur");
  await p.getByLabel("Full address").fill("A-12-3, Residensi Harmoni, Jalan Cheras");
  await p.getByLabel("Built-up size").fill("1050");
  await p.getByLabel("Bedrooms").fill("3");
  await p.getByLabel("Bathrooms").fill("2");
  await p.getByLabel("Floor level").fill("12");
  await p.getByLabel("Owner name").fill("Secret Owner");
  await p.getByLabel("Owner phone").fill("019-888 7777");
  await p.getByLabel("Marketing notes").fill("secret-note");
  await p.getByLabel("Choose photos").setInputFiles([
    { name: "front.png", mimeType: "image/png", buffer: await photo("#5b7ba8") }, { name: "hall.png", mimeType: "image/png", buffer: await photo("#a88f5b") }]);
  await p.getByRole("button", { name: "Save property" }).click();
  await p.waitForURL(/\/properties\/[0-9a-f-]{36}$/);
  const first = p.url();
  await p.locator('img[alt*="photo 1 of 2"]').waitFor();
  assert.ok(await p.locator('img[alt*="photo 1 of 2"]').evaluate(async (i) => { await i.decode(); return i.naturalWidth === 1920; }), "photo resized and loads");
  ok("property added with validation, installment estimate and 2 photos");
  await shot(p, "property-detail");

  await p.getByRole("button", { name: "Copy details" }).click();
  await toast(p, "Marketing details copied");
  const text = await p.evaluate(() => navigator.clipboard.readText());
  assert.match(text, /RM 650,000/); assert.match(text, /Test Realty/);
  for (const secret of ["Secret Owner", "888 7777", "A-12-3", "secret-note"]) assert.ok(!text.includes(secret), `share text leaks ${secret}`);
  ok("copied marketing text is complete and leaves out private details");

  await p.goto(`${first}/edit`);
  await p.getByLabel("Set as main photo").click();
  await toast(p, "Main photo updated");
  await p.getByLabel("Delete photo").last().click();
  await p.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await toast(p, "Photo deleted");
  await p.waitForFunction(() => document.querySelectorAll('img[alt="Property photo"]').length === 1);
  await p.getByLabel("Property title").fill("Residensi Harmoni corner unit (reduced)");
  await p.getByLabel("Asking price").fill("630000");
  await p.getByRole("button", { name: "Save changes" }).click();
  await p.waitForURL(first);
  await p.getByText("RM 630,000").locator("visible=true").first().waitFor();
  ok("property edited, main photo changed, photo deleted");

  const add = async (f) => {
    await p.goto("/properties/new");
    await p.getByLabel("Transaction type").selectOption(f.txn);
    await p.getByLabel("Property title").fill(f.title);
    await p.getByLabel("Property category").selectOption(f.category);
    if (f.price) await p.getByLabel("Asking price").fill(f.price);
    if (f.rent) await p.getByLabel("Rental price per month").fill(f.rent);
    await p.getByLabel("Area", { exact: false }).first().fill(f.area);
    await p.getByLabel("State").selectOption(f.state);
    if (f.address) await p.getByLabel("Full address").fill(f.address);
    await p.getByRole("button", { name: "Save property" }).click();
  };
  await add({ txn: "For Sale", title: "Another title", category: "Flat", price: "1", area: "Cheras", state: "Kuala Lumpur", address: "a-12-3 residensi harmoni jalan cheras" });
  await p.getByRole("alertdialog").getByText("Same address").waitFor();
  await shot(p, "duplicate-warning");
  await p.getByRole("button", { name: "Go back" }).click();
  ok("duplicate address is caught before saving");
  await add({ txn: "For Rent", title: "Studio near LRT 100%", category: "Studio", rent: "1500", area: "Kajang", state: "Selangor" });
  await p.waitForURL(/\/properties\/[0-9a-f-]{36}$/);
  await add({ txn: "For Sale / Rent", title: "Terrace in Seremban 2", category: "Terrace House", price: "480000", rent: "1900", area: "Seremban", state: "Negeri Sembilan" });
  await p.waitForURL(/\/properties\/[0-9a-f-]{36}$/);

  const titles = async (q) => { await p.goto(`/properties?${q}`); await p.locator("main h1").waitFor(); return p.locator("main h2 a").allInnerTexts(); };
  assert.equal((await titles("")).length, 3);
  assert.equal((await titles("txn=For+Rent")).length, 2);
  assert.deepEqual(await titles("txn=For+Rent&max=1600"), ["Studio near LRT 100%"]);
  assert.deepEqual(await titles("txn=For+Sale&sort=price_asc"), ["Terrace in Seremban 2", "Residensi Harmoni corner unit (reduced)"]);
  assert.deepEqual(await titles("sort=price_desc&min=400000&max=500000"), ["Terrace in Seremban 2"]);
  assert.equal((await titles("sort=oldest"))[0], "Residensi Harmoni corner unit (reduced)");
  assert.deepEqual(await titles("state=Selangor&area=Kajang&category=Studio&type=Residential"), ["Studio near LRT 100%"]);
  assert.deepEqual(await titles("q=100%25"), ["Studio near LRT 100%"]);
  assert.deepEqual(await titles("q=%2C)%22%27_"), []);
  assert.deepEqual(await titles("page=99"), []);
  ok("filters, price range, sorting, special characters and out-of-range pages");
  await p.goto("/properties");
  await p.getByLabel("Search properties").fill("seremban");
  await p.waitForURL(/q=seremban/);
  await p.waitForFunction(() => document.querySelectorAll("main h2 a").length === 1);
  await p.getByRole("button", { name: "Clear filters" }).click();
  await p.waitForFunction(() => document.querySelectorAll("main h2 a").length === 3);
  await p.getByLabel("Add to favourites").first().click();
  await p.getByLabel("Remove from favourites").waitFor();
  await p.getByRole("button", { name: "Favourites", exact: true }).click();
  await p.waitForFunction(() => document.querySelectorAll("main h2 a").length === 1);
  await p.getByRole("button", { name: "Clear filters" }).click();
  await p.waitForFunction(() => document.querySelectorAll("main h2 a").length === 3);
  await shot(p, "properties-grid");
  await p.getByLabel("Table view").click();
  await p.getByRole("link", { name: "Price" }).click();
  await p.waitForURL(/sort=price_asc/);
  assert.match(await p.locator("tbody tr").first().innerText(), /Studio/);
  await shot(p, "properties-table");
  ok("live search, favourites, table view and column sorting");
  await p.context().close();
  return first;
}

async function leadFlow() {
  const p = await newPage(state);
  const add = async (category, fields, selects = {}) => {
    await p.goto("/leads/new");
    await p.getByRole("radio", { name: category }).click();
    for (const [k, v] of Object.entries(fields)) await p.getByLabel(k, { exact: false }).first().fill(v);
    await p.getByLabel("Lead source").selectOption("Facebook Ads");
    for (const [k, v] of Object.entries(selects)) await p.getByLabel(k).selectOption(v);
    await p.getByRole("button", { name: "Save lead" }).click();
  };
  await add("Buyer", { "Full name": "Aina Buyer", "Phone number": "012-345 6789", "Minimum budget": "700000", "Maximum budget": "600000" });
  await p.getByText("Maximum must be at least the minimum budget").waitFor();
  assert.equal(await p.getByLabel("Full name").inputValue(), "Aina Buyer", "form keeps values after an error");
  await p.getByLabel("Minimum budget").fill("500000");
  await p.getByLabel("Classification").selectOption("Hot");
  await p.getByRole("button", { name: "Save lead" }).click();
  await p.waitForURL(/\/leads\/[0-9a-f-]{36}$/);
  const buyer = p.url();
  await add("Buyer", { "Full name": "Twin", "Phone number": "+60 12-345 6789" });
  await p.getByText(/Already used by Aina Buyer \(LEAD-/).waitFor();
  await add("Property owner", { "Full name": "Omar Owner", "Phone number": "013-222 3333", "Property address": "5 Jalan Damai", "Appointment date": `${klDay(1)}T15:00` });
  await p.waitForURL(/\/leads\/[0-9a-f-]{36}$/);
  await p.getByText("5 Jalan Damai").waitFor();
  await add("Tenant", { "Full name": "Tina Tenant", "Phone number": "014-222 3333", "Budget per month": "1800", "Rental duration": "24" });
  await p.waitForURL(/\/leads\/[0-9a-f-]{36}$/);
  await p.getByText("24 months").waitFor();
  const tenant = p.url();
  ok("owner, buyer and tenant forms; budget check; duplicate phone caught in another format");

  await p.goto(buyer);
  const popup = p.context().waitForEvent("page");
  await p.getByRole("button", { name: "WhatsApp" }).click();
  await p.getByLabel("Message").fill("Hi Aina, still looking?");
  await p.getByRole("dialog").getByLabel(/Next follow-up/).fill(`${klDay(0)}T23:30`);
  await p.getByRole("button", { name: "Open WhatsApp and record" }).click();
  assert.match((await popup).url(), /wa\.me\/60123456789\?text=Hi%20Aina/);
  await toast(p, "WhatsApp follow-up recorded");
  await p.getByText("New → Contacted").waitFor();
  assert.equal(await p.getByLabel("Lead status", { exact: true }).inputValue(), "Contacted");
  await p.getByRole("tab", { name: "Notes" }).click();
  await p.getByLabel("Add a note").fill("Prefers high floor");
  await p.getByRole("button", { name: "Add note" }).click();
  await toast(p, "Note added");
  await p.getByRole("button", { name: "Log contact" }).click();
  await p.getByLabel("What was discussed").fill("Called back, wants a viewing");
  await p.getByRole("button", { name: "Save record" }).click();
  await toast(p, "Contact recorded");
  await p.getByRole("tab", { name: "Timeline" }).click();
  await p.getByText("Prefers high floor").waitFor();
  await p.getByText("Called back, wants a viewing").first().waitFor();
  ok("WhatsApp opens and is recorded, status moved, note, call and timeline");

  await p.goto(tenant);
  await p.getByLabel("Lead status", { exact: true }).selectOption("Converted");
  await toast(p, "Lead marked as Converted");
  const names = async (q) => { await p.goto(`/leads?${q}`); await p.locator("main h1").waitFor(); return p.locator("tbody a").allInnerTexts(); };
  assert.deepEqual(await names("category=Tenant&status=Converted&source=Facebook+Ads"), ["Tina Tenant"]);
  assert.deepEqual(await names("classification=Hot"), ["Aina Buyer"]);
  assert.equal((await names("stage=open")).length, 2);
  assert.deepEqual(await names("stage=follow-up"), ["Aina Buyer"]);
  for (const q of ["0123456789", "012-345", "%2B60 12 345 6789", "aina"]) assert.deepEqual(await names(`q=${q}`), ["Aina Buyer"], q);
  assert.deepEqual(await names("sort=name"), ["Aina Buyer", "Omar Owner", "Tina Tenant"]);
  ok("lead search, every filter and sorting");
  await p.context().close();
  return { buyer, tenant };
}
async function masterFlow() {
  const p = await newPage(state);
  await p.goto("/settings");
  await p.getByLabel("Short form").fill("SRC");
  await p.locator('[name="meaning"]').fill("Seri Contoh");
  await p.getByRole("button", { name: "Add", exact: true }).click();
  await toast(p, "Short form added");
  await p.goto("/master/new");
  await p.getByRole("button", { name: "Save", exact: true }).click();
  await p.locator('[name="title"][aria-invalid="true"]').waitFor();
  const paste = async (text) => { await p.getByLabel("Listing text").fill(text); await p.getByRole("button", { name: "Fill the form" }).click(); };
  await paste("DS Terrace Taman Contoh, Kajang\n22x70, FH, Non Bumi, 4R3B\nBU 1,800 sqft\nRM450K nego\nCOA welcome\nContact: Aminah 012-345 6780 REN 12345\nhttps://t.me/contoh/123");
  await p.getByText("Land size worked out from 22 x 70 ft.").waitFor();
  const val = (n) => p.locator(`[name="${n}"]`).inputValue();
  assert.deepEqual([await val("ad_permission"), await val("furnishing"), await val("category")], ["Unknown", "", "Double Storey Terrace"]);
  await shot(p, "master-new");
  await p.getByRole("button", { name: "Save and add next" }).click();
  const cleared = () => p.waitForFunction(() => document.querySelector('[name="title"]').value === "");
  await cleared();
  await paste("Seri Contoh Condo Wangsa Maju\nRM480k\n1,050 sqft, 3 bilik 2 bilik air\nNO COA");
  await p.getByRole("button", { name: "Save and add next" }).click();
  await cleared();
  await paste("Factory Shah Alam\nBU 10,000 sqft\nRM3.2M\nCOA ok");
  await p.getByRole("button", { name: "Save", exact: true }).click();
  await p.waitForURL(/\/master\/[0-9a-f-]{36}$/);
  ok("pasted listings fill the form, unknowns stay blank, unclear points are flagged");

  // The other flows add records at the same time, so only this flow's listings are compared
  const T = "DS Terrace Taman Contoh, Kajang", W = "Seri Contoh Condo Wangsa Maju", F = "Factory Shah Alam";
  const find = async (q, extra = "") => {
    await p.goto(`/master?view=compact&q=${encodeURIComponent(q)}${extra}`);
    await p.getByText(/listings? found/).waitFor();
    return (await p.locator("main ul li a.truncate").allInnerTexts()).filter((t) => [T, W, F].includes(t)).sort();
  };
  for (const [q, want] of [["Kajang rumah teres bawah 450k", [T]], ["Kajang rumah teres bawah 400k", []], ["Wangsa Maju condo 3 bilik", [W]], ["wm condo", [W]], ["KL condo above 1000 sqft", [W]],
    ["Shah Alam factory 10000 sqft", [F]], ["kilang s alam", [F]], ["landed freehold", [T]], ["Property boleh COA", [T, F]], ["Property boleh advertise", []], ["src", [W]], ["kajnag", [T]],
    ["industrial above 3 million", [F]], ["%' or zz=zz", []]]) assert.deepEqual(await find(q), want.sort(), q);
  assert.deepEqual(await find("", "&area=Kajang|Shah+Alam&coa_status=COA+Allowed"), [T, F].sort());
  assert.deepEqual(await find("", "&min=400000&max=500000&beds=4"), [T]);
  ok("search bar: Malay, English, shorthand, own short forms, misspelling, filters");

  await p.goto("/dashboard");
  await p.getByLabel("Buyer requirements").fill("Kajang teres");
  await p.getByRole("button", { name: "Search listings only" }).click();
  await p.waitForURL(/\/master\?q=Kajang/);
  await p.getByText("1 listing found").waitFor();
  await p.getByRole("button", { name: "Save search" }).click();
  await p.getByLabel("Search name").fill("Mr Tan");
  await p.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await toast(p, "Search saved");
  await shot(p, "master-search");
  await p.getByRole("button", { name: /^Area/ }).click();
  await p.getByRole("menuitemcheckbox", { name: "Shah Alam" }).click();
  await p.getByText("No listings match").waitFor();
  await p.keyboard.press("Escape");
  await p.goto("/master");
  await p.getByRole("link", { name: "Kajang teres" }).waitFor();
  await p.getByRole("link", { name: "Mr Tan", exact: true }).click();
  await p.getByText("1 listing found").waitFor();
  ok("dashboard search, multi-select filter, saved and recent searches");

  await p.getByRole("link", { name: T }).locator("visible=true").first().click();
  await p.waitForURL(/\/master\/[0-9a-f-]{36}$/);
  const url = p.url();
  const message = new URL(await p.getByRole("link", { name: "Check availability" }).getAttribute("href"));
  assert.equal(message.pathname, "/60123456780");
  assert.equal(message.searchParams.get("text"), `Hi, Ikhwan here from Test Realty, REN 00000.\n\nMay I check whether this property is still available?\n\nProperty: ${T}\nLocation: Kajang, Selangor\nAsking Price: RM 450,000\n\nIs co-agency and advertising allowed?\n\nThank you.`);
  await p.getByRole("button", { name: "Copy details" }).click();
  await toast(p, "Property details copied");
  const copied = await p.evaluate(() => navigator.clipboard.readText());
  assert.match(copied, /RM 450,000/);
  for (const secret of ["Aminah", "345 6780", "t.me", "12345"]) assert.ok(!copied.includes(secret), `copied text leaks ${secret}`);
  await p.getByLabel("Availability", { exact: true }).selectOption("Available");
  await toast(p, "Availability: Available");
  await p.getByLabel("Advertising permission").selectOption("Allowed");
  await toast(p, "Advertising permission: Allowed");
  await p.getByLabel("New note").fill("Keys at guardhouse");
  await p.getByRole("button", { name: "Add note" }).click();
  await p.getByRole("listitem").getByText("Keys at guardhouse").waitFor();
  await p.getByRole("link", { name: "Edit" }).click();
  await p.getByLabel("Asking price").fill("430000");
  await p.getByRole("button", { name: "Save changes" }).click();
  await p.waitForURL(url);
  await p.getByText("RM 430,000").first().waitFor();
  await shot(p, "master-detail");
  assert.deepEqual(await find("", "&tab=drops"), [T]);
  assert.deepEqual(await find("Property boleh advertise"), [T]);
  ok("agent message, copied details, status replies, notes, price drop");

  await p.goto(url);
  await p.getByRole("button", { name: "Archive" }).click();
  await toast(p, "Listing archived");
  assert.deepEqual(await find("kajang teres"), []);
  assert.deepEqual(await find("", "&tab=archived"), [T]);
  await p.goto(url);
  await p.getByRole("button", { name: "Restore" }).click();
  await toast(p, "Listing restored");
  await p.goto("/master"); await shot(p, "master-home");
  await p.goto("/master?view=cards"); await shot(p, "master-cards");
  ok("archive and restore");
  await p.context().close();
  return url;
}
async function importFlow() {
  const p = await newPage(state);
  const summary = p.getByTestId("import-summary");
  const load = async (files) => { await p.goto("/master/import", { waitUntil: "networkidle" }); await p.getByLabel("Listing file").setInputFiles(files); };
  const csv = (name, body) => ({ name, mimeType: "text/csv", buffer: Buffer.from(body) });
  const go = async (n, result) => {
    const button = p.getByRole("button", { name: `Import ${n}`, exact: true });
    assert.equal(await button.isDisabled(), true, "permission is asked first");
    await p.getByRole("checkbox").click();
    await button.click();
    await p.getByText(result).waitFor({ timeout: 40_000 });
  };
  await load(csv("x.pdf", "x"));
  await p.getByText("Choose an Excel (.xlsx), CSV or JSON file.").waitFor();
  await load("tests/fixtures/listings.xlsx");
  await p.getByLabel("Harga (RM) goes to").waitFor();
  assert.equal(await p.getByLabel("Pegangan goes to").inputValue(), "tenure");
  assert.equal(await summary.innerText(), "2 ready to import, 1 of them with something to check later. 1 will be left out");
  await p.getByLabel("If a listing does not say sale or rent").selectOption("For Sale");
  await p.getByText('Asking price not understood: "call me".').waitFor();
  await p.getByLabel("Telegram channel or source").first().fill("Contoh Import");
  await shot(p, "import");
  await go("3 listings", "3 added, 0 prices updated, 0 already in your list");
  await shot(p, "import-done");
  await p.getByRole("link", { name: "View these listings" }).click();
  await p.getByText("3 listings found").waitFor();
  ok("Excel import: Malay headings, dates, unclear values flagged");

  const head = "Nama,Harga,Lokasi,Link\n";
  await load(csv("again.csv", `${head}Import Contoh A,440k,Gombak,https://t.me/import/1\nImport Contoh B,1.3m,Rawang,https://t.me/import/2\n"Import, D",300k,Nilai,\n`));
  await go("3 listings", "1 added, 1 prices updated, 1 already in your list");
  await p.goto("/master?tab=drops&q=contoh+a");
  await p.getByText("RM 15,000 lower").locator("visible=true").first().waitFor();
  await p.goto("/master?tab=review&q=contoh+c");
  await p.getByRole("link", { name: "Import Contoh C" }).locator("visible=true").first().click();
  await p.getByRole("button", { name: "Mark as checked" }).click();
  await toast(p, "Marked as checked");
  await p.getByText("Please check").waitFor({ state: "detached" });
  ok("CSV import: price update, no doubles, review list");

  await p.goto("/master/import");
  await p.getByRole("tab", { name: "Paste messages" }).click();
  await p.getByRole("textbox", { name: "Messages" }).fill("Paste Contoh condo Sentul\nRM410k 3R2B\n-----\nPaste Contoh teres Nilai\nRM390k FH");
  await go("2 listings", "2 added, 0 prices updated, 0 already in your list");

  const N = 3000;
  await load({ name: "big.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(Array.from({ length: N }, (_, i) => ({ title: `Bulk ${i}`, price: 200000 + i, area: "Bahau", description: `Unit ${i} near shops. `.repeat(20) })))) });
  const t = Date.now();
  await go("3,000 listings", "3,000 added, 0 prices updated, 0 already in your list");
  ok(`JSON import of ${N} listings in ${((Date.now() - t) / 1000).toFixed(1)}s; pasted messages split`);
  await p.goto("/master/import");
  for (const name of ["big.json", "again.csv", "Pasted text", "listings.xlsx"]) {
    await p.getByRole("listitem").filter({ has: p.getByRole("link", { name, exact: true }) }).getByRole("button", { name: "Undo" }).click();
    await p.getByRole("alertdialog").getByRole("button", { name: "Undo import" }).click();
    await p.getByRole("link", { name, exact: true }).waitFor({ state: "detached" });
  }
  await p.goto("/master?q=bulk");
  await p.getByText("0 listings found").waitFor();
  ok("imports undone");
  await p.context().close();
}
async function telegramFlow() {
  const calls = [], TOKEN = `123456789:${"A".repeat(35)}`;
  const api = createServer((req, res) => {
    let body = "";
    req.on("data", (d) => (body += d)).on("end", () => {
      const [, token, method] = /^\/bot([^/]+)\/(\w+)$/.exec(req.url);
      calls.push({ method, body: JSON.parse(body || "{}") });
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(token === TOKEN ? { ok: true, result: method === "getMe" ? { username: "contoh_bot" } : true } : { ok: false }));
    });
  }).listen(3999);
  const p = await newPage(state);
  const connect = async (token) => { await p.getByLabel("Bot token").fill(token); await p.getByRole("button", { name: "Connect bot" }).click(); };
  await p.goto("/master/telegram", { waitUntil: "networkidle" });
  await connect("hello");
  await p.getByText("This is not a bot token").waitFor();
  await connect(TOKEN.replace("A", "B"));
  await toast(p, "Telegram did not accept this token");
  await connect(TOKEN);
  await p.getByText("Link @contoh_bot to you").waitFor();
  await shot(p, "telegram-link");
  const hook = calls.find((c) => c.method === "setWebhook").body;
  const code = (await p.getByRole("link", { name: "Open the bot" }).getAttribute("href")).split("start=")[1];
  const send = async (update, secret = hook.secret_token) => {
    const r = await fetch(hook.url, { method: "POST", redirect: "manual", headers: { "Content-Type": "application/json", "X-Telegram-Bot-Api-Secret-Token": secret }, body: JSON.stringify(update) });
    return { status: r.status, text: r.status === 200 ? ((await r.json()).text ?? "") : "" };
  };
  const chat = { id: -1005, type: "channel", title: "Contoh Agen", username: "contohagen" }, date = Math.floor(Date.now() / 1000);
  const dm = (text, x = {}) => ({ message: { message_id: 1, date, chat: { id: 77, type: "private" }, from: { id: 77 }, text, ...x } });
  const post = (id, text, kind = "channel_post") => ({ [kind]: { message_id: id, date, chat, text } });
  assert.equal((await send(dm("x"), "wrong")).status, 401);
  assert.match((await send(dm("Condo Sentul RM400k"))).text, /private bot/);
  assert.match((await send(dm(`/start ${code}`))).text, /^Linked/);
  await p.getByRole("button", { name: "I pressed Start" }).click();
  await p.getByRole("heading", { name: "Forward a listing" }).waitFor();
  const origin = { forward_origin: { type: "channel", chat, message_id: 3, date } };
  const saved = (await send(dm("Tele Contoh condo Sentul\nRM410k 3R2B", origin))).text;
  assert.match(saved, /^1 saved\n\nML-\d+ Tele Contoh/);
  assert.match((await send(dm("Tele Contoh condo Sentul\nRM410k 3R2B", origin))).text, /1 already in your list/);
  assert.match((await send(dm("Tele Contoh condo Sentul\nRM395k 3R2B", origin))).text, /1 price or status updated/);
  assert.match((await send(dm("ok"))).text, /not saved/);
  await p.goto(saved.match(/http\S+/)[0]);
  await p.getByRole("heading", { name: /Tele Contoh/ }).waitFor();
  assert.equal(await p.locator('a[href="https://t.me/contohagen/3"]').count() > 0, true, "original link kept");
  ok("Telegram: token checked, bot linked, forwarded listing saved once, price updated, strangers refused");

  await send({ my_chat_member: { chat, new_chat_member: { status: "administrator" } } });
  await send(post(10, "Saluran Contoh teres Nilai RM390k"));
  await p.goto("/master?q=saluran");
  await p.getByText("0 listings found").waitFor();
  await p.goto("/master/telegram", { waitUntil: "networkidle" });
  await p.getByText("Waiting for your approval").waitFor();
  await p.getByRole("button", { name: "Allow", exact: true }).click();
  await p.getByLabel("Which admin agreed?").fill("Ali, WhatsApp");
  await p.getByRole("button", { name: "Allow channel" }).click();
  await p.getByText("Tick this first").waitFor();
  await p.getByRole("checkbox").check();
  await p.getByRole("button", { name: "Allow channel" }).click();
  await toast(p, "Channel allowed");
  await send(post(11, "Saluran Contoh teres Nilai RM390k"));
  await send(post(11, "Saluran Contoh teres Nilai RM370k", "edited_channel_post"));
  await send(post(11, "BOOKED ❌❌❌\nSaluran Contoh teres Nilai RM370k", "edited_channel_post"));
  await send(post(12, "Selamat pagi semua"));
  await p.goto("/master?q=saluran");
  await p.getByText("1 listing found").waitFor();
  await p.getByText("RM 370,000").locator("visible=true").first().waitFor();
  await p.getByText("Reserved", { exact: true }).locator("visible=true").first().waitFor();
  await p.goto("/master/telegram", { waitUntil: "networkidle" });
  await p.getByText("Allowed by Ali, WhatsApp").waitFor();
  await shot(p, "telegram");
  await p.goto("/master", { waitUntil: "networkidle" });
  const mine = p.getByRole("region", { name: "My channel" });
  await mine.getByRole("button", { name: "Contoh Agen" }).click(); await toast(p, "This is now your channel");
  await mine.getByRole("link", { name: "Connect Telegram" }).waitFor(); // this browser has no Telegram sign-in
  await mine.getByRole("button", { name: "Create link" }).click();
  const board = await mine.getByRole("link", { name: "Open", exact: true }).getAttribute("href"), a = await newPage(undefined);
  await a.goto(board.replace(/.$/, (c) => (c === "A" ? "B" : "A"))); await a.getByText("This link is no longer open").waitFor();
  await a.goto(board, { waitUntil: "networkidle" });
  await a.getByRole("button", { name: /^Booked 1$/ }).click(); await a.getByRole("heading", { name: /Saluran Contoh/ }).waitFor();
  assert.equal(await a.locator("li h2").count(), 1, "only the channel's own booked post"); assert.equal(await a.getByText(/Ali, WhatsApp|Condo Sentul/).count(), 0);
  await a.getByRole("button", { name: "300k to 500k" }).click(); await a.getByText("1 listing", { exact: true }).waitFor();
  await a.getByRole("button", { name: "Below 200k" }).click(); await a.getByText("No listings match").waitFor();
  await shot(a, "board");
  await mine.getByRole("button", { name: "Close link" }).click(); await toast(p, "Link closed");
  await a.goto(board); await a.getByText("This link is no longer open").waitFor(); await a.context().close();
  ok("agents' link: only the owner's channel, by status, type and price, and closed again");
  await p.goto("/master/telegram", { waitUntil: "networkidle" });
  await p.getByRole("button", { name: "Pause" }).click();
  await toast(p, "Channel paused");
  await send(post(13, "Saluran Contoh dua Nilai RM300k"));
  await p.getByRole("button", { name: "Remove", exact: true }).click();
  await p.getByRole("alertdialog").getByRole("button", { name: "Remove" }).click();
  await toast(p, "Channel removed");
  await p.goto("/master?q=saluran");
  await p.getByText("0 listings found").waitFor();
  await p.goto("/master/telegram", { waitUntil: "networkidle" });
  await p.getByRole("button", { name: "Disconnect" }).click();
  await p.getByRole("alertdialog").getByRole("button", { name: "Disconnect" }).click();
  await p.getByLabel("Bot token").waitFor();
  assert.equal((await send(dm("Condo Sentul RM400k"))).status, 401);
  ok("Telegram channels: nothing saved before approval, edits, pause, removal, disconnect");
  api.close();
  await p.context().close();
}
async function duplicateFlow() {
  const p = await newPage(state);
  const csv = ["Name,Project,Type,Price,Built up,Bed,Location,Agent,Phone,Floor",
    "Kembar Satu,Kembar Residence,Condo,500000,1050,3,Setapak,Farah,019-888 7777,", "Kembar Dua,KEMBAR RESIDENCE,Condo,505000,1055,3,Setapak,Lim,018-222 3333,",
    "Kembar Tiga,Kembar Residence,Condo,500000,1050,3,Setapak,Farah,60198887777,8", "Kembar Lain,Kembar Residence,Condo,500000,1050,2,Setapak,Farah,0198887777,"].join("\n");
  await p.goto("/master/import", { waitUntil: "networkidle" });
  await p.getByLabel("Listing file").setInputFiles({ name: "kembar.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await p.getByRole("checkbox").click();
  await p.getByRole("button", { name: "Import 4 listings" }).click();
  await p.getByText("4 added").first().waitFor();
  await p.goto("/master/duplicates");
  const group = p.locator("main > ul > li, main ul.space-y-4 > li").filter({ hasText: "Kembar" }).first();
  await group.waitFor();
  assert.equal(await p.getByText("Kembar Lain").count(), 0, "different room count is not suspected");
  await shot(p, "duplicates");
  const open = async (name) => { await p.goto(`/master?view=compact&q=${encodeURIComponent(name)}`); await p.getByRole("link", { name, exact: true }).locator("visible=true").first().click(); await p.waitForURL(/\/master\/[0-9a-f-]{36}$/); return (await p.locator("h1 + div").innerText()).match(/ML-\d+/)[0]; };
  const two = await open("Kembar Dua"), three = await open("Kembar Tiga"), one = await open("Kembar Satu");
  await p.getByRole("button", { name: `Same property: ${two}` }).click();
  await toast(p, "Marked as the same property");
  await p.getByText("Same property, other listings").waitFor();
  await p.getByRole("button", { name: `Different: ${three}` }).click();
  await toast(p, "Kept as different properties");
  await p.getByText("Is this the same property?").waitFor({ state: "detached" });
  await shot(p, "duplicate-detail");
  await p.goto("/master?view=compact&q=kembar");
  await p.getByText("4 listings found").waitFor();
  assert.equal(await p.getByText("2 listings, same property").count(), 2);
  await open("Kembar Dua");
  await p.getByRole("button", { name: "Separate" }).click();
  await toast(p, "Separated");
  await p.getByLabel("Report a duplicate").fill("abc");
  await p.getByRole("button", { name: "Link", exact: true }).click();
  await p.getByText("Write a code such as ML-00012").first().waitFor();
  await p.getByLabel("Report a duplicate").fill(one.toLowerCase());
  await p.getByRole("button", { name: "Link", exact: true }).click();
  await p.getByText("Same property, other listings").waitFor();
  ok("duplicates: suspected, confirmed, kept apart, separated, reported by code; nothing merged");

  await p.goto("/master/agents?q=farah");
  await p.getByText("3 listings").waitFor();
  await shot(p, "agents");
  await p.getByRole("link", { name: "Farah" }).click();
  await p.waitForURL(/agents\/60198887777$/);
  await p.getByLabel("Ask about Kembar Lain").click();
  const ask = p.getByRole("link", { name: "Ask about 2 listings" });
  const url = new URL(await ask.getAttribute("href"));
  assert.equal(url.pathname, "/60198887777");
  assert.match(url.searchParams.get("text"), /^Hi, Ikhwan here from Test Realty, REN 00000\.\n\nMay I check whether these properties are still available\?\n\n1\. Kembar [\s\S]*\n2\. Kembar /);
  const [wa] = await Promise.all([p.context().waitForEvent("page"), ask.click()]);
  await wa.close();
  await p.getByText("asked today").first().waitFor();
  assert.equal(await p.getByText("asked today").count(), 2);
  await shot(p, "agent");
  await p.goto("/master?view=compact&tab=waiting&q=kembar");
  await p.getByText("2 listings found").waitFor();
  await p.goto("/master/agents/60198887777", { waitUntil: "networkidle" });
  await p.getByRole("button", { name: `Still available: ${one}` }).click();
  await toast(p, "Checked today");
  await p.getByRole("link", { name: "Kembar Satu" }).waitFor({ state: "detached" });
  await p.getByLabel("Your note").fill("Balas cepat");
  await p.getByRole("button", { name: "Save note" }).click();
  await toast(p, "Note saved");
  await p.reload();
  assert.equal(await p.getByLabel("Your note").inputValue(), "Balas cepat");
  await p.goto("/master?view=compact&tab=due&q=kembar");
  await p.getByText("3 listings found").waitFor();
  await p.getByRole("link", { name: "Kembar Lain" }).waitFor();
  ok("agents: one per phone number, one message for several listings, waiting list, checked again, notes");
  await p.context().close();
}
let agentPhoto;
async function advertiseFlow(property, listing) {
  const p = await newPage(state);
  await p.goto(`${listing}/advertise`);
  await p.getByRole("heading", { name: "Not ready to advertise" }).waitFor();
  assert.equal(await p.getByRole("button", { name: "Copy text" }).count(), 0);
  await p.getByRole("button", { name: "Update Facebook" }).click();
  await p.getByLabel("Status").selectOption("Published");
  await p.getByRole("button", { name: "Save", exact: true }).click();
  await toast(p, "This listing is not ready to advertise.");
  await shot(p, "ad-not-ready");
  await p.goto(listing, { waitUntil: "networkidle" });
  await p.getByLabel("Photo permission").selectOption("Allowed");
  await toast(p, "Photo permission: Allowed");
  const png = Buffer.from((await p.evaluate(() => { const k = document.createElement("canvas"); k.width = 1200; k.height = 900; const x = k.getContext("2d"); x.fillStyle = "#7a9"; x.fillRect(0, 0, 1200, 900); return k.toDataURL("image/png"); })).split(",")[1], "base64");
  await p.getByLabel("Choose listing photos").setInputFiles([1, 2].map((n) => ({ name: `${n}.png`, mimeType: "image/png", buffer: png })));
  await toast(p, "Photos added");
  await p.getByAltText("Listing photo 2").waitFor();
  await p.getByRole("button", { name: "Delete photo 2" }).click();
  await p.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await p.getByAltText("Listing photo 2").waitFor({ state: "detached" });
  agentPhoto = await p.getByAltText("Listing photo 1").getAttribute("src");
  await p.getByRole("link", { name: "Advertise", exact: true }).click();
  await p.waitForURL(/advertise$/);
  const box = p.getByRole("textbox", { name: "Facebook text" });
  const text = await box.inputValue();
  assert.match(text, /^🏡 DS Terrace Taman Contoh, Kajang\nUntuk Dijual\n\n💰 RM 430,000\n📍 Kajang, Selangor\n[\s\S]*Bilik tidur: 4[\s\S]*REN 00000\nTest Realty\n📞 012-000 0000\nhttps:\/\/wa\.me\/60120000000\n\nRef: ML-/);
  assert.doesNotMatch(text, /Aminah|345 6780|12345\n|t\.me/);
  await box.fill(`${text}\nCall 0123456780`);
  await p.getByText("Phone number 0123456780 is not yours").waitFor();
  assert.ok(await p.getByRole("button", { name: "Copy text" }).isDisabled());
  await p.getByRole("button", { name: "Undo my changes" }).click();
  await p.getByRole("button", { name: "Copy text" }).click();
  await toast(p, "Facebook text copied");
  assert.equal(await p.evaluate(() => navigator.clipboard.readText()), text);
  await p.getByRole("button", { name: "PropertyGuru", exact: true }).click();
  assert.match(await p.getByRole("textbox", { name: "PropertyGuru text" }).inputValue(), /For Sale in Kajang, Selangor/);
  const [file] = await Promise.all([p.waitForEvent("download"), p.getByRole("button", { name: "Download 1 photo" }).click()]);
  assert.match(file.suggestedFilename(), /^ML-\d+-01\.jpg$/);
  ok("ad text and photos open only with every permission; another agent's number blocks copying");

  await p.getByRole("button", { name: "Update Facebook" }).click();
  await p.getByLabel("Status").selectOption("Published");
  await p.getByLabel("Ad expires on").fill(klDay(-5));
  await p.getByRole("button", { name: "Save", exact: true }).click();
  await p.getByText("This is before the publish date").waitFor();
  await p.getByLabel("Ad expires on").fill(klDay(30));
  await p.getByLabel("Link to the ad").fill("https://www.facebook.com/x/1");
  await p.getByRole("button", { name: "Save", exact: true }).click();
  await toast(p, "Facebook: Published");
  await p.getByRole("link", { name: "Open ad" }).waitFor();
  await p.getByRole("button", { name: "Update Mudah" }).click();
  await p.getByLabel("Status").selectOption("Ready to Advertise");
  await p.getByRole("button", { name: "Save", exact: true }).click();
  await toast(p, "Mudah: Ready to Advertise");
  await p.evaluate(() => scrollTo(0, 0)); await shot(p, "advertise");
  await p.goto("/master?view=compact&tab=advertised&q=kajang"); await p.getByText("Ad on Facebook").waitFor();
  await p.goto(`${listing}/edit`);
  await p.getByLabel("Asking price").fill("425000");
  await p.getByRole("button", { name: "Save changes" }).click();
  await p.waitForURL(listing);
  await p.goto("/advertising");
  await p.getByText("Price changed").waitFor();
  await shot(p, "advertising");
  await p.getByRole("button", { name: "I updated the ad" }).click();
  await p.getByText("Nothing needs attention").waitFor();
  await p.goto(listing, { waitUntil: "networkidle" });
  await p.getByLabel("Availability", { exact: true }).selectOption("Sold");
  await toast(p, "Availability: Sold");
  await p.goto("/advertising"); await p.getByText("Unit is sold").first().waitFor();
  assert.equal(await p.getByText("Unit is sold").count(), 2);
  await p.goto(`${listing}/advertise`);
  for (const [name, status] of [["Facebook", "Removed"], ["Mudah", "Not Advertised"]]) {
    await p.getByRole("button", { name: `Update ${name}` }).click();
    await p.getByLabel("Status").selectOption(status);
    await p.getByRole("button", { name: "Save", exact: true }).click();
    await toast(p, `${name}: ${status}`);
  }
  await p.goto("/advertising?tab=ended"); await p.getByText("Removed", { exact: true }).waitFor();
  ok("ads recorded per platform; a changed price and a sold unit are flagged until dealt with");

  await p.goto("/advertising/templates?platform=Mudah", { waitUntil: "networkidle" });
  await p.getByLabel("Mudah template").fill("{title} {harga}");
  await p.getByRole("button", { name: "Save template" }).click();
  await p.getByText("{harga} is not in the list of fields").waitFor();
  await p.getByLabel("Mudah template").fill("Rumah: {title}\n{price_ms}\n{ren} {agency}\n{land}");
  await p.getByRole("button", { name: "Save template" }).click();
  await toast(p, "Template saved");
  await shot(p, "ad-templates");
  await p.goto(property);
  await p.getByRole("link", { name: "Advertise", exact: true }).click();
  await p.waitForURL(/advertise$/);
  await p.getByRole("button", { name: "Mudah", exact: true }).click();
  assert.match(await p.getByRole("textbox", { name: "Mudah text" }).inputValue(), /^Rumah: Residensi Harmoni[^\n]*\nRM [\d,]+/);
  await p.getByRole("button", { name: /^Download \d+ photo/ }).waitFor();
  ok("own templates, and own listings ready without asking an agent");
  await p.context().close();
}
async function exportFlow() {
  const p = await newPage(state), secs = (d) => String(Math.floor(Date.parse(`${klDay(-d)}T04:00:00Z`) / 1000));
  const m = (id, text, days = 2, x = {}) => ({ id, type: "message", date: `${klDay(-days)}T12:00:00`, date_unixtime: secs(days), from: "Agen", text, ...x });
  const file = (name, json) => ({ name, mimeType: "application/json", buffer: Buffer.from(JSON.stringify(json)) });
  const home = "WTS DST Eksport Heights, Glenmarie\nRM600K nego\nFH, Non Bumi\n4R3B reno\nAli 016-222 3333";
  const one = { name: "Eksport Satu", type: "private_channel", id: 9001, messages: [{ id: 1, type: "service", action: "create_channel", text: "" }, m(2, home), m(3, ["WTB ", { type: "bold", text: "Glenmarie" }, " double storey budget 650k freehold non bumi min 4 bilik prefer renovated\nSiti 017-444 5555"]),
    m(4, "Selamat pagi semua 🙏"), m(5, "WTS condo Glenmarie RM300k 3R2B", 2, { forwarded_from: "Saluran Lain" }), m(6, "WTS condo Glenmarie RM310k 3R2B leasehold", 400), m(7, "LELONG BANK Apartment Glenmarie 3R2B RM210k", 1)] };
  const all = { chats: { list: [one, { name: "Eksport Dua", type: "public_supergroup", id: 9002, messages: [m(8, home, 1)] }, { name: "Mak Rahsia", type: "personal_chat", id: 5, messages: [m(1, home)] }] } };
  const input = p.getByLabel("Telegram export files"), figures = async (id) => { await p.getByTestId(id).waitFor(); return Object.fromEntries((await p.getByTestId(id).locator("> div").all().then((d) => Promise.all(d.map((x) => x.innerText())))).map((t) => { const [k, v] = t.split("\n"); return [k, Number(v.replace(/,/g, ""))]; })); };
  await p.goto("/master/telegram", { waitUntil: "networkidle" });
  await input.setInputFiles({ name: "bad.json", mimeType: "application/json", buffer: Buffer.from("[1,2]") });
  await p.getByText("This is not a Telegram Desktop export").waitFor();
  await input.setInputFiles([file("result.json", all), file("satu.json", one)]);
  await p.getByText("Choose the channels to import").waitFor();
  assert.equal(await p.getByText("Mak Rahsia").count(), 0);
  await p.getByText("Left out: 1 personal chat").waitFor();
  await p.getByRole("button", { name: "Select all" }).click();
  await p.getByRole("button", { name: "Preview messages" }).click();
  assert.deepEqual(await figures("telegram-preview"), { "Total messages": 6, "Property listings": 3, "WTB requirements": 1, "Irrelevant messages": 1, "Forwarded, left out": 1 });
  await shot(p, "telegram-export-preview");
  const go = p.getByRole("button", { name: /^Import 3 listings and 1 WTB/ });
  assert.equal(await go.isDisabled(), true, "permission is asked first");
  await p.getByLabel(/admins of these channels agreed/).check();
  await go.click();
  await p.getByText("Import finished").first().waitFor();
  const got = await figures("telegram-result");
  assert.deepEqual([got["New listings"], got["New WTB requirements"], got.Duplicates, got["Irrelevant messages"]], [2, 1, 1, 1]);
  await p.getByText(/possible match/).waitFor();
  await shot(p, "telegram-export-result");
  ok("Telegram export: several files and channels, personal chats left out, true counts, repost counted as duplicate");

  await input.setInputFiles(file("satu.json", one));
  await p.getByRole("button", { name: "Preview messages" }).click();
  await p.getByLabel(/admins of these channels agreed/).check();
  await p.getByRole("button", { name: /^Import 2 listings/ }).click();
  await p.getByTestId("telegram-result").waitFor();
  const again = await figures("telegram-result");
  assert.deepEqual([again["New listings"], again["New WTB requirements"], again.Duplicates], [0, 0, 3]);
  await p.goto("/master?q=eksport");
  await p.getByRole("link", { name: /Eksport Heights/ }).locator("visible=true").first().click();
  await p.getByText("Also posted").waitFor();
  await p.getByRole("link", { name: "Eksport Satu" }).waitFor();
  assert.ok(await p.getByText("Unknown").count() > 3);
  ok("the same file adds nothing; every source is kept on the listing; missing facts say Unknown");

  await p.goto("/wanted?q=glenmarie");
  await p.getByText("1 post", { exact: true }).waitFor();
  await p.getByText("RM 650,000", { exact: false }).first().waitFor();
  await shot(p, "wanted");
  await p.getByRole("link", { name: "Find listings" }).click();
  await p.getByRole("region", { name: "Excellent Matches" }).getByText(/Eksport Heights/).first().waitFor();
  await p.goto("/deals?tab=excellent");
  const card = p.locator("li[data-deal]").filter({ hasText: "Eksport Heights" });
  await card.waitFor();
  const t = await card.innerText();
  assert.match(t, /\d+% match/); assert.match(t, /RM 50,000 below the budget/); assert.match(t, /Co-agency not confirmed/); assert.match(t, /Another agent's buyer/); assert.match(t, /Eksport Satu/);
  await shot(p, "deals");
  const read = async (button) => { await card.getByRole("button", { name: button }).click(); const d = p.getByRole("dialog"); const v = await d.getByLabel("Message").inputValue(); return { d, v, href: () => d.getByRole("link", { name: "Open WhatsApp" }).getAttribute("href") }; };
  let w = await read("Contact listing agent");
  assert.match(w.v, /^Hi, nak semak listing ni masih available\?\nBoleh co-agency\?/); assert.match(w.v, /RM 600,000/); assert.ok(!/017|Siti|650/.test(w.v), "the buyer's side stays private");
  await w.d.getByLabel("Message").fill("Teks sendiri");
  assert.equal(await w.href(), "https://wa.me/60162223333?text=Teks%20sendiri");
  await shot(p, "deals-whatsapp");
  await p.keyboard.press("Escape");
  w = await read("Contact buyer's agent");
  assert.match(w.v, /^Hi, masih mencari rumah berdasarkan WTB ni\?/); assert.ok(!/Eksport Heights|016/.test(w.v), "the listing stays private"); assert.match(await w.href(), /wa\.me\/60174445555/);
  await p.keyboard.press("Escape");
  await card.getByRole("button", { name: "Save", exact: true }).click();
  await toast(p, "Opportunity saved");
  await p.goto("/deals?tab=saved"); await card.waitFor();
  await card.getByRole("button", { name: "Mark as contacted" }).click(); await toast(p, "Marked as contacted");
  await p.goto("/deals?tab=contacted"); await card.waitFor();
  await card.getByRole("button", { name: "Close", exact: true }).click(); await toast(p, "Opportunity closed");
  await p.goto("/deals?tab=closed"); await card.waitFor();
  ok("Deal Matcher: match, budget difference, sources, both WhatsApp messages, saved, contacted, closed");

  await p.goto("/settings", { waitUntil: "networkidle" });  // typing before the page is ready is overwritten
  await p.getByLabel("To the listing agent").fill("Salam, {property} ada lagi?");
  await p.getByRole("button", { name: "Save messages" }).click();
  await toast(p, "Messages saved");
  await p.goto("/deals?tab=closed");
  assert.match((await read("Contact listing agent")).v, /^Salam, .*Eksport Heights.* ada lagi\?$/);
  await p.keyboard.press("Escape");
  await p.goto("/master/import", { waitUntil: "networkidle" }); await p.setInputFiles('input[type="file"]', file("satu.json", one)).catch(() => {});
  await p.getByText("This is a Telegram Desktop export").waitFor();
  await p.goto("/master/telegram", { waitUntil: "networkidle" });
  for (const n of ["Eksport Dua", "Eksport Satu"]) {
    await p.locator("li").filter({ hasText: n }).getByRole("button", { name: "Remove data" }).click();
    await p.getByRole("alertdialog").getByRole("button", { name: "Remove" }).click();
    await p.locator("li").filter({ hasText: n }).waitFor({ state: "detached" });
    if (n === "Eksport Dua") {
      const other = await newPage(state);
      await other.goto("/master?q=eksport"); await other.getByRole("link", { name: /Eksport Heights/ }).locator("visible=true").first().waitFor();
      await other.context().close();
    }
  }
  await p.goto("/master?q=eksport"); await p.getByText("0 listings found").waitFor();
  await p.goto("/wanted?q=glenmarie"); await p.getByText("No post matches this search").waitFor();
  ok("own WhatsApp message, and all data of a channel removed");
  await p.context().close();
}
const [property, { buyer, tenant }, listing] = await Promise.all([propertyFlow(), leadFlow(), masterFlow()]);
await Promise.all([importFlow(), telegramFlow(), exportFlow(), duplicateFlow(), advertiseFlow(property, listing)]);

await page.goto("/master?q=harmoni");
await page.getByRole("link", { name: /Residensi Harmoni/ }).locator("visible=true").first().click();
await page.waitForURL(property);
ok("own listing appears in the Master List and opens the original");

// ------------------------------------------------------------ demo mode and buyer matching
{
  await page.goto("/dashboard");
  const before = await page.getByRole("link", { name: /^Total WTS Listings/ }).innerText();
  await page.goto("/settings");
  await page.getByRole("button", { name: "Turn on Demo Mode" }).click();
  await page.waitForURL(/dashboard/);
  await page.getByText("Every listing, agent and buyer here is fictional").waitFor();
  assert.match(await page.getByRole("link", { name: /^Total WTS Listings/ }).innerText(), /\b59\b/);
  await page.getByRole("heading", { name: "Reduced prices" }).waitFor();
  await page.getByRole("heading", { name: "Best matches for my buyers" }).waitFor();
  await shot(page, "demo-dashboard");
  await page.getByLabel("Buyer requirements").fill("WTB URGENT\n\nArea Shah Alam / Setia Alam / Klang\nDouble Storey Terrace\nBudget max RM650k\nFreehold only\nNon Bumi\nMin 4 bedrooms\nPrefer renovated\nNama: Encik Rahman\n012-999 8888");
  await page.getByRole("button", { name: "Find Matches" }).click();
  await page.waitForURL(/\/matching$/);
  assert.equal(page.url().includes("012"), false);
  const group = (n) => page.getByRole("region", { name: n });
  await group("Excellent Matches").waitFor();
  await shot(page, "matching");
  for (const g of ["Excellent Matches", "Good Matches"]) for (const card of await group(g).locator("li[data-code]").all()) {
    const t = await card.innerText();
    assert.ok(Number(t.match(/RM ([\d,]+)/)[1].replace(/,/g, "")) <= 650000 && /Freehold/.test(t) && /Non-Bumi Lot/.test(t) && /(Shah Alam|Setia Alam|Klang)/.test(t) && !/Not met/.test(t), t);
  }
  assert.match(await group("Needs Verification").innerText(), /Lot status not stated|Tenure not stated|Maximum budget not stated/);
  assert.match(await group("Alternative Options").innerText(), /Not met: /);
  const row = (k) => page.locator(`[data-req="${k}"]`);
  await row("tenure").getByRole("radio", { name: "Ignore" }).click();
  await group("Excellent Matches").getByText("Leasehold").first().waitFor();
  await row("tenure").getByRole("radio", { name: "Mandatory" }).click();
  await group("Excellent Matches").getByText("Leasehold").first().waitFor({ state: "detached" });
  await page.getByLabel("Budget flexibility").selectOption("5");
  await page.getByText(/Over budget by/).first().waitFor();
  await page.getByLabel("Budget flexibility").selectOption("0");
  await page.getByLabel("Add a requirement").selectOption({ label: "Must not mention" });
  await page.getByLabel("Answer").fill("perwira");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await row("exclude").waitFor();
  await page.locator("[aria-busy=false]").first().waitFor();
  const boxes = group("Excellent Matches").getByLabel("Select");
  await boxes.nth(0).check(); await boxes.nth(1).check();
  await page.getByRole("button", { name: "Compare" }).click();
  await page.getByRole("dialog").getByRole("row", { name: /^Price RM/ }).waitFor();
  await shot(page, "compare");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Copy for buyer" }).click();
  await toast(page, "Agent details are left out");
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  assert.match(copied, /Hi, ini pilihan rumah[\s\S]*1\. [\s\S]*2\. /);
  assert.doesNotMatch(copied, /Demo Agent|010-000|Demo Channel/);
  await page.getByRole("button", { name: "Save buyer" }).click();
  assert.equal(await page.getByRole("dialog").getByLabel("Name").inputValue(), "Encik Rahman");
  assert.equal(await page.getByRole("dialog").getByLabel("Phone number").inputValue(), "012-999 8888");
  await page.getByRole("dialog").getByRole("button", { name: "Save buyer" }).click();
  await page.waitForURL(/matching\?lead=/);
  await group("Excellent Matches").getByRole("button", { name: "Shortlist" }).first().click();
  await toast(page, "Shortlisted for Encik Rahman");
  await page.getByRole("link", { name: "Open lead profile" }).click();
  await page.getByText("Tell me when a new listing").waitFor();
  assert.match(await page.locator("main").innerText(), /Shah Alam, Setia Alam, Klang[\s\S]*Shortlist[\s\S]*Double Storey Terrace/);
  ok("buyer matching: strict groups, toggles, flexibility, compare, copy, save, shortlist");

  await page.goto("/leads?view=board");
  const card = page.locator("li", { hasText: "Demo Buyer Siti" });
  await card.dragTo(page.getByRole("region", { name: "Qualified" }));
  await toast(page, "Demo Buyer Siti: Qualified");
  await page.getByLabel("Stage of Demo Buyer Hafiz").selectOption("Contacted");
  await toast(page, "Demo Buyer Hafiz: Contacted");
  await page.reload();
  await page.getByRole("region", { name: "Qualified" }).getByText("Demo Buyer Siti").waitFor();
  await shot(page, "board");
  await page.goto("/alerts");
  await page.getByText(/Demo Buyer Ahmad's requirements/).waitFor();
  await page.goto("/master/import");
  await page.getByText("Import works in Live Mode").waitFor();
  await page.goto("/master?view=cards");
  await page.getByLabel("Switch light or dark mode").click();
  await page.reload();
  assert.equal(await page.evaluate(() => document.documentElement.classList.contains("dark")), true);
  await shot(page, "cards-dark");
  const small = [];
  await Promise.all(Object.entries({ phone: 375, tablet: 820 }).map(async ([name, width]) => {
    const p = await newPage(await page.context().storageState(), { viewport: { width, height: 900 }, hasTouch: true });
    for (const path of ["/dashboard", "/matching?lead=" + (await page.context().request.get("/alerts").then((r) => r.text())).match(/matching\?lead=([0-9a-f-]{36})/)[1], "/leads?view=board", "/alerts", "/deals", "/wanted", "/master?view=cards"]) {
      await p.goto(path); await p.locator("main h1").waitFor();
      if (path.startsWith("/matching")) await p.locator("li[data-code]").first().waitFor();
      if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)) small.push(`${name} ${path}`);
      await shot(p, `demo-${name}-${path.split("?")[0].slice(1)}`);
    }
    await p.context().close();
  }));
  assert.deepEqual(small, []);
  await page.getByLabel("Switch light or dark mode").click();
  await page.getByLabel("Collapse or expand menu").click();
  await page.reload();
  assert.ok((await page.getByRole("complementary").boundingBox()).width < 100);
  await page.getByLabel("Collapse or expand menu").click();
  await page.goto("/settings");
  await page.getByRole("button", { name: "Delete demo records" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await toast(page, "Demo records deleted");
  await page.goto("/dashboard");
  assert.equal(await page.getByRole("link", { name: /^Total WTS Listings/ }).innerText(), before);
  assert.equal(await page.getByText("Demo Buyer").count(), 0);
  ok("board, alerts, dark mode, collapsed menu, small screens; demo removed and real records unchanged");
}

// ------------------------------------------------------------ links, tasks, calendar, reports
await page.goto(buyer);
await page.getByRole("button", { name: "Link property" }).click();
await page.getByRole("combobox", { name: /Property/ }).fill("harmoni");
await page.getByRole("option", { name: /Residensi Harmoni/ }).click();
await page.getByRole("dialog").getByRole("button", { name: "Link property" }).click();
await toast(page, "Linked");
await page.getByLabel(/Relationship with/).selectOption("Viewing");
await toast(page, "Relationship updated");
await shot(page, "lead-profile");
await page.goto(property);
await page.getByRole("link", { name: "Aina Buyer" }).first().waitFor();
ok("lead and property linked, visible from both sides");

const addTask = async (title, day) => {
  await page.goto("/tasks");
  await page.getByRole("button", { name: "Add follow-up" }).click();
  await page.getByRole("dialog").getByRole("textbox", { name: /^Task/ }).fill(title);
  await page.getByRole("dialog").getByLabel(/^Due/).fill(`${day}T09:00`);
  await page.getByRole("dialog").getByRole("button", { name: "Add follow-up" }).click();
  await toast(page, "Follow-up added");
};
await addTask("Overdue call", klDay(-2));
await addTask("Later call", klDay(5));
const counts = async () => (await page.getByLabel("Task lists").waitFor(), await page.getByLabel("Task lists").innerText()).replace(/\s+/g, " ").trim();
await page.goto("/tasks?view=overdue");
assert.equal(await counts(), "Today 1 Overdue 1 Upcoming 1 Completed 0");
await page.getByRole("checkbox", { name: /Overdue call/ }).click();
await toast(page, "Follow-up completed");
await page.getByText("Nothing overdue").waitFor();
assert.equal(await counts(), "Today 1 Overdue 0 Upcoming 1 Completed 1");
await page.goto("/tasks?view=upcoming");
await shot(page, "tasks");
await page.getByLabel(/^Edit TASK/).click();
await page.getByRole("dialog").getByRole("textbox", { name: /^Task/ }).fill("Later call edited");
await page.getByRole("button", { name: "Save changes" }).click();
await page.getByText("Later call edited").waitFor();
ok("tasks: today, overdue, upcoming, completed, edit");

await page.goto(`/calendar?date=${klDay(1)}`);
await page.getByRole("button", { name: "Add event" , exact: true }).click();
await page.getByLabel("Title").fill("Viewing with Aina");
await page.getByLabel("Starts").fill(`${klDay(1)}T15:30`);
assert.equal(await page.getByLabel("Ends").inputValue(), `${klDay(1)}T16:30`);
await page.getByRole("dialog").getByRole("button", { name: "Add event" }).click();
await toast(page, "Event added");
await page.getByRole("button", { name: /Appointment: Omar Owner/ }).waitFor();
await shot(page, "calendar-month");
for (const v of ["week", "day"]) {
  await page.goto(`/calendar?view=${v}&date=${klDay(1)}`);
  await page.getByRole("button", { name: /Viewing with Aina/ }).waitFor();
  await page.getByRole("button", { name: /Appointment: Omar Owner/ }).waitFor();
  await shot(page, `calendar-${v}`);
}
await page.getByRole("button", { name: /Viewing with Aina/ }).click();
await page.getByLabel("Title").fill("Viewing moved");
await page.getByRole("button", { name: "Save changes" }).click();
await page.getByRole("button", { name: /Viewing moved/ }).click();
await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
await toast(page, "Event deleted");
ok("calendar: month, week, day; add, edit, delete; owner appointment shown");

await page.goto(property);
await page.getByLabel("Property status").selectOption("Sold");
await toast(page, "Marked as Sold");
await page.goto("/dashboard");
const stat = async (l) => Number((await page.getByRole("link", { name: new RegExp(`^${l}\\s*\\d+$`) }).innerText()).match(/\d+$/)[0]);
assert.deepEqual(await Promise.all(["Active listings", "Available", "Sold", "Total leads", "New leads", "Active buyers", "Active owners", "Hot leads", "Need follow-up"].map(stat)), [2, 2, 1, 3, 1, 1, 1, 1, 1]);
await shot(page, "dashboard");
ok("dashboard figures match the records");
await page.goto("/reports");
const tile = async (l) => page.getByText(l, { exact: true }).locator("..").innerText();
assert.match(await tile("Lead conversion rate"), /33\.3%/);
assert.match(await tile("Follow-up completion rate"), /50%/);
await page.getByLabel("Terrace House: 1, 33% of total").waitFor();
await shot(page, "reports");
await page.getByLabel("Period").selectOption({ label: "Last month" });
await page.waitForURL(/from=/);
await page.getByText("0 of 0 leads converted").waitFor();
ok("reports and date range");

// ------------------------------------------------------------ BMV radar and listings sent by agents
async function radarFlow() {
  const p = await newPage(state), up = p.getByLabel("Market data file");
  await p.goto("/radar");
  await p.getByText("Getting the radar ready").waitFor();
  await p.getByText("NAPIC could not be reached").waitFor(); // it starts by itself, and can be started again
  await p.getByRole("button", { name: "Get sales from NAPIC" }).waitFor();
  await p.getByRole("link", { name: "Market data", exact: true }).first().click();
  await p.waitForLoadState("networkidle");
  const head = "Property Type,District,Mukim,Scheme Name/Area,Road Name,\"Month, Year of Transaction Date\",Tenure,Land/Parcel Area,Main Floor Area,Unit Level,Transaction Price";
  const lines = [0, 1, 2, 3, 4, 5].map((n) => `2 - 2 1/2 Storey Terraced,Gombak,Rawang,TAMAN UJI RADAR,JALAN ${n},${klDay(-40 - n * 30)},Freehold,130,150,,"RM ${598 + n},000"`);
  await up.setInputFiles({ name: "napic.csv", mimeType: "text/csv", buffer: Buffer.from([head, ...lines, "Cluster House,Gombak,,X,,2026-01-01,Freehold,130,150,,500000", "Detached,Johor Bahru,,X,,2026-01-01,Freehold,130,150,,500000"].join("\n")) });
  assert.match(await p.getByTestId("market-summary").innerText(), /6 ready to import\. 2 left out/);
  await p.getByText("Type not compared: Cluster House: 1").waitFor();
  const go = p.getByRole("button", { name: "Import 6 prices" });
  await p.getByLabel(/I am allowed to use this data/).check();
  assert.equal(await go.isDisabled(), true, "the size unit is asked first");
  await p.getByLabel("Sizes in this file are in").selectOption("sqm");
  await shot(p, "radar-import");
  await go.click();
  await p.getByText("6 prices added, 0 already recorded.").waitFor();
  ok("market data: columns matched, unusable rows explained, size unit asked for");
  for (const price of ["700,000", "710,000", "720,000"]) {
    await p.getByLabel("Where it comes from").fill("Ujian Portal"); await p.locator('select[name="category"]').selectOption("Double Storey Terrace"); await p.getByLabel("Project or taman").fill("Taman Uji Radar"); await p.locator('input[name="area"]').fill("Rawang"); await p.locator('select[name="state"]').selectOption("Selangor");
    await p.locator('input[name="price"]').fill(price); await p.locator('input[name="land_sqft"]').fill("1,400");
    await p.getByRole("button", { name: "Add price" }).click();
    await p.waitForFunction(() => document.querySelector('input[name="price"]').value === "");
  }
  await p.goto("/master/new");
  await p.getByLabel("Property name").or(p.getByLabel("Property title")).first().fill("Teres Radar murah");
  const set = async (n, v) => { const f = p.locator(`[name="${n}"]`).first(); if (await f.evaluate((x) => x.tagName) === "SELECT") await f.selectOption(v); else await f.fill(v); };
  for (const d of await p.locator("details:not([open]) > summary").all()) await d.click();
  for (const [n, v] of [["category", "Double Storey Terrace"], ["project_name", "Tmn Uji Radar"], ["area", "Rawang"], ["state", "Selangor"], ["tenure", "Freehold"], ["land_sqft", "1400"], ["asking_price", "450000"]]) await set(n, v);
  await p.getByRole("button", { name: "Save", exact: true }).click();
  await p.waitForURL(/\/master\/[0-9a-f-]{36}$/);
  await p.goto("/radar");
  const card = p.locator("[data-radar]").filter({ hasText: "Teres Radar murah" });
  await card.waitFor();
  const text = await card.innerText();
  assert.match(text, /High confidence/); assert.match(text, /RM 601,000/); assert.match(text, /25% below/); assert.match(text, /RM 710,000/); assert.match(text, /37% below/);
  await shot(p, "radar");
  await p.goto("/dashboard");
  assert.match(await p.getByRole("link", { name: /Potential BMV Opportunities/ }).innerText(), /\n1\n/);
  await p.goto("/master?q=" + encodeURIComponent("rawang bmv 20%"));
  await p.getByText("At least 20% below completed sales").waitFor();
  await p.locator("table").getByText("BMV 25%").waitFor();
  await p.goto("/master?bmv=30&q=rawang"); await p.getByText("0 listings found").waitFor();
  // An investor's message turns into a lead whose requirement uses the radar
  await p.goto("/leads/new");
  await p.getByRole("radio", { name: "Buyer" }).click();
  for (const [k, v] of [["Full name", "Investor Rawang"], ["Phone number", "012-555 0199"], ["Preferred location", "Rawang"], ["Maximum budget", "600000"]]) await p.getByLabel(k, { exact: false }).first().fill(v);
  await p.getByLabel("Lead source").selectOption("Referral");
  await p.getByRole("button", { name: "Save lead" }).click();
  await p.waitForURL(/\/leads\/[0-9a-f-]{36}$/);
  const investor = p.url().split("/").pop();
  await p.goto(`/matching?lead=${investor}`);
  await p.getByLabel("Add a requirement").selectOption("bmv");
  await p.locator('[data-req="bmv"]').getByRole("textbox").fill("20"); await p.keyboard.press("Enter");
  await p.getByText("Price 25% below completed sales").first().waitFor();
  ok("radar in search, dashboard and buyer matching");
  await p.goto("/radar"); await card.getByText(/Fits .*Investor Rawang/).waitFor();
  await card.getByRole("link", { name: "See the comparables and costs" }).click();
  const keep = p.getByRole("button", { name: "Shortlist for Investor Rawang" });
  await keep.click(); await toast(p, "Shortlisted for Investor Rawang");
  await p.locator('[aria-pressed="true"][aria-label="Shortlist for Investor Rawang"]').waitFor();
  await shot(p, "radar-buyers");
  await p.goto(`/leads/${investor}`); await p.getByRole("link", { name: /Teres Radar murah/ }).first().waitFor();
  await p.goto("/radar"); await card.getByRole("link", { name: "Teres Radar murah" }).click();
  await p.getByRole("link", { name: "Open listing" }).click(); await p.getByRole("heading", { name: /Your buyers who fit/ }).waitFor();
  ok("radar: buyers who fit are named and shortlisted, and show on the lead");
  await p.goto("/radar?min=40"); await p.getByText("Nothing here").waitFor();
  await p.goto("/radar?max=400000"); await p.getByText("Nothing here").waitFor();
  await p.goto("/radar?min=10&most=20"); await p.getByText("Nothing here").waitFor(); await p.getByRole("link", { name: /Check first/ }).click(); await card.waitFor();
  await p.goto("/radar"); await card.getByRole("link", { name: "See the comparables and costs" }).click();
  await p.getByRole("heading", { name: "NAPIC completed sales" }).waitFor();
  assert.equal(await p.locator("table").nth(0).locator("tbody tr").count(), 6); assert.equal(await p.locator("table").nth(1).locator("tbody tr").count(), 3);
  assert.match(await p.getByRole("link", { name: /Brickz/ }).getAttribute("href"), /site%3Abrickz\.my%20Tmn%20Uji%20Radar/);
  await p.getByLabel("Where it comes from").fill("Mudah"); await p.locator('input[name="price"]').fill("715,000"); await p.getByRole("button", { name: "Add price" }).click(); // the rest is filled in from the listing
  await p.waitForFunction(() => document.querySelectorAll("table")[1]?.querySelectorAll("tbody tr").length === 4);
  const profit = p.getByTestId("flip-profit"), before = await profit.innerText();
  await p.getByLabel("Renovation").fill("10,000");
  assert.notEqual(await profit.innerText(), before);
  await p.getByRole("button", { name: "Use these costs for every property" }).click();
  await toast(p, "Costs saved for every property");
  await p.reload();
  assert.equal(await p.getByLabel("Renovation").inputValue(), "10000");
  await shot(p, "radar-detail");
  ok("radar: sales and asking prices compared separately, shortlist limits hold, comparables shown, flip costs saved");
  radarListing = p.url();

  // NAPIC's published sales, from a stand-in for its site
  let version = 1, broken = false, drops = 0, slow = 0;
  const sold = (n, state, district) => Array.from({ length: n }, (_, i) => `${district ?? { "Negeri Sembilan": "Seremban" }[state] ?? state},130,150,,"${klDay(-60 - i).slice(0, 7)}",2 - 2 1/2 Storey Terraced,JALAN ${district ?? state} ${i},TAMAN RASMI,Freehold,"RM ${700 + i},000",sq.m,sq.m,`);
  const napic = createServer(async (req, res) => {
    await new Promise((r) => setTimeout(r, slow));
    if (broken) { res.statusCode = 503; return res.end(); }
    if (req.url.startsWith("/profile/")) return res.end(JSON.stringify({ allowDataAccess: true, lastPublishDate: version }));
    const { State: asked, District: district } = Object.fromEntries(new URL(req.url, "http://x").searchParams);
    if (district === "Klang" && drops-- > 0) { res.statusCode = 504; return res.end(); }
    if (asked === "Kuala Lumpur") return res.end("\n"); // as NAPIC does
    res.end(['District,Land/Parcel Area,Main Floor Area,Mukim,"Month, Year of Transaction Date",Property Type,Road Name,Scheme Name/Area,Tenure,Transaction Price,Unit,Unit,Unit Level', ...sold(version === 1 ? 5 : 4, asked ?? "Kuala Lumpur", district)].join("\n"));
  }).listen(3997);
  await p.goto("/radar/data", { waitUntil: "networkidle" });
  broken = true; await p.getByRole("button", { name: "Get sales from NAPIC" }).click(); await p.getByText("NAPIC could not be reached").waitFor();
  broken = false; drops = 3; await p.getByRole("button", { name: "Get sales from NAPIC" }).click(); await p.getByText("NAPIC could not be reached").waitFor({ timeout: 30_000 });
  // A copy that stopped part way is made again when the radar opens, and one dropped request does not stop it
  drops = 1; await p.goto("/radar"); await p.getByText("55 completed sales from NAPIC are ready").first().waitFor({ timeout: 40_000 });
  await p.goto("/radar/data", { waitUntil: "networkidle" });
  await p.getByText(/^55 home sales from the last three years/).waitFor();
  await p.getByRole("button", { name: "Check for newer sales" }).click(); await toast(p, "You already have NAPIC's latest sales");
  version = 2; await p.getByRole("button", { name: "Check for newer sales" }).click(); await toast(p, "44 completed sales from NAPIC are ready");
  // Two windows at once: the one started last finishes, the other stops, and nothing is lost
  version = 1; slow = 300;
  const twin = await p.context().newPage(); await twin.goto("/radar/data", { waitUntil: "networkidle" });
  await p.getByRole("button", { name: "Check for newer sales" }).click(); await p.getByText("Getting sold prices for Petaling").waitFor();
  await twin.getByRole("button", { name: "Check for newer sales" }).click();
  await p.getByText("copied in another window").waitFor({ timeout: 30_000 }); await twin.getByText("55 completed sales from NAPIC are ready").first().waitFor({ timeout: 40_000 });
  slow = 0; await twin.close(); await p.reload(); await p.getByText(/^55 home sales from the last three years/).waitFor();
  await shot(p, "radar-napic");
  await p.goto("/radar"); await card.waitFor();
  await new Promise((r) => napic.close(r) && napic.closeAllConnections());
  ok("radar: NAPIC sales copied in one tap, replaced by newer ones, and kept when NAPIC is down");
  await p.context().close();
}
async function submissionFlow() {
  const p = await newPage(state);
  await p.goto("/master/submissions", { waitUntil: "networkidle" });
  await p.getByRole("button", { name: "Create my link" }).click();
  submitLink = await p.getByLabel("Your submission link").inputValue();
  const a = await newPage(undefined);
  await a.goto(submitLink.replace(/.$/, (c) => (c === "A" ? "B" : "A")));
  await a.getByText("This link is no longer open").waitFor();
  await a.goto(submitLink, { waitUntil: "networkidle" });
  await a.getByRole("button", { name: "Send listing" }).click();
  await a.getByText("Paste the listing details").waitFor();
  const png = Buffer.from((await a.evaluate(() => { const k = document.createElement("canvas"); k.width = 800; k.height = 600; const x = k.getContext("2d"); x.fillStyle = "#3a6"; x.fillRect(0, 0, 800, 600); return k.toDataURL("image/png"); })).split(",")[1], "base64");
  await a.getByLabel("Choose photos").setInputFiles([1, 2].map((n) => ({ name: `rumah${n}.png`, mimeType: "image/png", buffer: png })));
  await a.getByLabel("Listing details").fill("WTS Semi-D Hantaran Hills, Semenyih\nRM890k nego\nFreehold 4R3B 40x80");
  await a.getByLabel("Your name").fill("Ejen Luar"); await a.getByLabel("Your phone").fill("013-555 6666");
  await a.getByLabel("May advertise this listing").check(); await a.getByLabel(/May use these photos/).check(); await a.getByLabel(/I may share this listing/).check();
  await shot(a, "submit");
  await a.getByRole("button", { name: "Send listing" }).click();
  await a.getByText("Listing sent. Terima kasih!").waitFor();
  assert.equal(await a.getByText(/could not be sent/).count(), 0);
  await a.context().close();
  await p.reload();
  assert.equal(await p.getByAltText(/from Ejen Luar/).count(), 2);
  await shot(p, "submissions");
  await p.getByRole("button", { name: "Add to my listings" }).click();
  await p.getByRole("link", { name: "View listing" }).click();
  await p.getByRole("link", { name: /Hantaran Hills/ }).locator("visible=true").first().click();
  await p.getByRole("heading", { name: /Hantaran Hills/ }).waitFor();
  await p.getByAltText("Listing photo 2").waitFor();
  assert.equal(await p.getByLabel("Advertising permission").inputValue(), "Allowed"); assert.equal(await p.getByLabel("Photo permission").inputValue(), "Allowed"); assert.equal(await p.getByLabel("Co-agency").inputValue(), "Unknown");
  ok("agent submission: wrong link refused, photos arrive, owner accepts, permissions carried over");
  await p.goto("/master/submissions", { waitUntil: "networkidle" });
  await p.getByRole("button", { name: "Close link" }).click();
  await toast(p, "Link closed");
  const b = await newPage(undefined); await b.goto(submitLink); await b.getByText("This link is no longer open").waitFor(); await b.context().close();
  await p.getByRole("button", { name: "Open link" }).click(); await toast(p, "Link open");
  await p.context().close();
}
let radarListing, submitLink;
await Promise.all([radarFlow(), submissionFlow()]);

// ------------------------------------------------------------ owner assistant
let assistantChat;
async function assistantFlow() {
  const sent = [], asks = [], hooks = []; let slow = 0, refuse = false;
  // A small stand-in for the AI: enough for the sixteen test conversations
  const think = (all) => {
    const t = all.join("\n"), has = (re) => re.test(t), pick = (list) => list.find(([re]) => has(re))?.[1] ?? null;
    return {
      reply: "Hi, I am the AI assistant to Ikhwan Arif (REN 35921). I can't promise a result, but Ikhwan will gladly help you.",
      facts: {
        ownership: pick([[/dibeli/i, "buyer"], [/an agent/i, "agent"], [/menyewa/i, "tenant"], [/owner|i own/i, "owner"]]) ?? "unknown", name: null, phone: null,
        location: t.match(/kajang|mont kiara|setia alam|cheras|bangi|klang|puchong|shah alam|nilai|seremban/i)?.[0] ?? null,
        property_type: pick([[/condo/i, "Condominium"], [/apartment/i, "Apartment"], [/teres|terrace/i, "Terrace House"]]),
        expected_price: pick([[/550k/, 550000], [/1\.2 million/, 1200000], [/380k/, 380000], [/480k/, 480000]]),
        timeline: pick([[/belum plan/, "Just Exploring"], [/bulan depan/, "Within 1 Month"], [/5 bulan/, "3-6 Months"], [/2 months|3 bulan|secepat/, "1-3 Months"]]),
        motivation: pick([[/pindah kerja/, "pindah kerja"], [/relocating/, "relocating"], [/upgrade/, "upgrade"]]), wants_consultation: has(/jumpa|consultation/i) || null, preferred_time: t.match(/esok pukul 3 petang/)?.[0] ?? null,
      },
      signals: { opt_out: has(/jangan hantar/), wants_human: has(/dengan Ikhwan terus/), complaint: has(/teruk/i), cannot_answer: false },
    };
  };
  const outside = createServer((req, res) => {
    let body = "";
    req.on("data", (d) => (body += d)).on("end", async () => {
      const b = JSON.parse(body || "{}"), json = (x) => { res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(x)); };
      if (req.url === "/v1/configs/webhook") { if (refuse) { res.statusCode = 401; return json({}); } hooks.push(b.url); return json({ url: b.url }); }
      if (req.url === "/messages") { sent.push({ url: req.url, to: b.to, text: b.text.body }); return json({ messages: [{ id: `wamid.out${sent.length}` }] }); }
      asks.push(b);
      if (slow) await new Promise((r) => setTimeout(r, slow));
      json({ id: "msg_1", type: "message", role: "assistant", model: b.model, stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 1000, output_tokens: 200 },
        content: [{ type: "text", text: JSON.stringify(think(b.messages.filter((m) => m.role === "user").map((m) => m.content))) }] });
    });
  }).listen(3998);
  const until = async (label, test, ms = 20_000) => { for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 200))) if (await test()) return; throw new Error(`Never happened: ${label}`); };
  const p = await newPage(state);
  const open = (path) => p.goto(path, { waitUntil: "networkidle" });
  const mode = (name) => p.getByRole("group", { name: "Assistant mode" }).getByRole("button", { name });
  const setMode = async (name) => { await mode(name).click(); await p.locator(`[data-mode="${name}"]`).waitFor(); };

  await open("/assistant/settings");
  await p.getByRole("button", { name: "Connect WhatsApp" }).click();
  await toast(p, "WhatsApp is connected");
  const old = hooks[0];
  assert.match(old, /\/api\/whatsapp\/[0-9a-f]{64}$/);
  assert.ok(!(await p.content()).includes(old.slice(-64)));
  // A refused key changes nothing: the address in use keeps working
  const alive = (address) => fetch(address, { method: "POST", body: JSON.stringify({ entry: [{ changes: [{ field: "messages", value: { metadata: { phone_number_id: "7" }, messages: [{ from: "1", id: "x", timestamp: "1", type: "text", text: { body: "x" } }] } }] }] }) }).then((r) => r.status);
  refuse = true;
  await p.getByRole("button", { name: "Connect WhatsApp" }).click();
  await toast(p, "refused the key");
  assert.equal(await alive(old), 200);
  refuse = false;
  await p.getByRole("button", { name: "Connect WhatsApp" }).click();
  for (const end = Date.now() + 10_000; hooks.length < 2 && Date.now() < end;) await new Promise((r) => setTimeout(r, 100));
  const hook = hooks[1];
  await until("the new address works", async () => (await alive(hook)) === 200);
  assert.equal(await alive(old), 401);
  ok("assistant: WhatsApp connects with one press, a refused key keeps the old address");
  // By hand, for a partner without this
  await p.getByText("Give the address to your partner yourself").click();
  assert.ok(await p.getByRole("button", { name: "Make a new address" }).isVisible());
  await shot(p, "assistant-connect");
  let n = 0;
  const post = async (value, field = "messages") => {
    const r = await fetch(hook, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ object: "whatsapp_business_account", entry: [{ id: "1", changes: [{ field, value: { messaging_product: "whatsapp", metadata: { phone_number_id: "777" }, ...value } }] }] }) });
    return r.status;
  };
  const says = (from, text, ad) => post({ contacts: [{ wa_id: from, profile: { name: from === "60131112222" ? "Aminah Contoh" : "Klien Contoh" } }],
    messages: [{ from, id: `wamid.in${++n}`, timestamp: String(Math.floor(Date.now() / 1000)), type: "text", text: { body: text }, ...(ad ? { referral: { source_type: "ad", source_id: ad, headline: "Nak jual rumah?", ctwa_clid: "c" } } : {}) }] });
  assert.equal((await fetch(hook.replace(/[0-9a-f]{64}$/, "0".repeat(64)), { method: "POST", body: JSON.stringify({ entry: [{ changes: [{ field: "messages", value: { metadata: { phone_number_id: "7" }, messages: [{ from: "1", id: "x", timestamp: "1", type: "text", text: { body: "x" } }] } }] }] }) })).status, 401);

  assert.equal(await says("60131110000", "Mak, dah makan?"), 200);
  await open("/assistant");
  await p.getByText("No leads yet").waitFor();
  assert.equal(await says("60131112222", "Salam", "AD-1"), 200);
  await open("/assistant");
  await p.getByText("Nak jual rumah?").waitFor();
  // The lead is kept at once, but nothing answers it before the ad is marked
  await p.getByRole("link", { name: /Aminah Contoh/ }).getByText("From a new ad").waitFor();
  await p.getByRole("link", { name: /^1\s*Raw$/ }).waitFor();
  await mode("Live").click();
  await toast(p, "Mark an owner ad first");
  await p.getByRole("button", { name: "Owner ad" }).click();
  await toast(p, "Marked as an owner ad");
  await mode("Live").click();
  await toast(p, "Run the test conversations first");
  await setMode("Draft");
  ok("assistant: personal chat leaves no trace, a new ad waits to be marked, Live refused before the tests");

  await says("60131112222", "Salam, saya owner rumah teres di Kajang", "AD-1");
  await until("a draft", async () => { await open("/assistant"); return p.getByText("Reply to approve").count(); });
  assert.equal(sent.length, 0);
  await p.getByRole("link", { name: /Aminah Contoh/ }).click();
  await p.waitForURL(/assistant\/[0-9a-f-]{36}/);
  assistantChat = new URL(p.url()).pathname;
  await p.getByLabel("Suggested reply").fill("Salam Aminah, saya pembantu AI Ikhwan Arif (REN 35921).");
  await p.getByRole("button", { name: "Send this reply" }).click();
  await toast(p, "Reply sent");
  assert.deepEqual(sent, [{ url: "/messages", to: "60131112222", text: "Salam Aminah, saya pembantu AI Ikhwan Arif (REN 35921)." }]);
  await p.getByText("Kajang").first().waitFor();
  await shot(p, "assistant-chat");
  ok("assistant: a draft is edited, approved and sent once");

  await open("/assistant/practice");
  await p.getByLabel("Your message").fill("Salam, saya owner condo di Cheras. Nak jual 480k dalam 3 bulan, boleh jumpa");
  await p.getByRole("button", { name: "Send", exact: true }).click();
  await p.getByTestId("practice-score").getByText("Hot").waitFor();
  await p.getByRole("button", { name: "Run all tests" }).click();
  await p.getByText("16 of 16 passed").waitFor({ timeout: 90_000 });
  assert.equal(sent.length, 1, "practice never reaches WhatsApp");
  await shot(p, "assistant-practice");
  await setMode("Live");
  await says("60131112222", "Nak jual 550k bulan depan");
  await until("a live reply", () => sent.length === 2);
  await open("/assistant");
  await p.locator('[data-mode="Live"]').waitFor();
  ok("assistant: sixteen test conversations pass, then replies go out by themselves");

  slow = 4000;
  const before = asks.length;
  await says("60131112222", "Rumah saya lot tepi");
  await until("the AI is writing", () => asks.length > before);
  await open(assistantChat);
  await p.getByRole("button", { name: "Take over" }).click();
  await toast(p, "You have taken over");
  await new Promise((r) => setTimeout(r, 5000));
  slow = 0;
  assert.equal(sent.length, 2, "nothing is sent after taking over");
  await p.getByLabel("Your reply").fill("Saya Ikhwan sendiri di sini.");
  await p.getByRole("button", { name: "Send", exact: true }).click();
  await until("a typed reply", () => sent.length === 3);
  await open(assistantChat);
  await p.getByRole("button", { name: "Hand back to AI" }).click();
  await toast(p, "The assistant will answer");
  await post({ message_echoes: [{ from: "60100000000", to: "60131112222", id: "wamid.echo1", timestamp: String(Math.floor(Date.now() / 1000)), type: "text", text: { body: "Saya call sekejap lagi" } }] }, "smb_message_echoes");
  await open(assistantChat);
  await p.getByText("You replied from your phone").first().waitFor();
  await p.getByText("Saya call sekejap lagi").waitFor();
  ok("assistant: taking over stops a reply being written, so does replying from the phone");

  await says("60133334444", "Salam, saya owner banglo di Seremban, boleh jumpa esok pukul 3 petang?", "AD-1");
  await until("a reply to the second client", () => sent.length === 4);
  await open("/assistant");
  await p.getByText("Meeting to confirm").waitFor();
  await shot(p, "assistant-inbox");
  await p.getByRole("link", { name: /Klien Contoh/ }).click();
  await p.getByLabel("Meeting time").fill(`${klDay(1)}T15:00`);
  await p.getByRole("button", { name: "Accept meeting" }).click();
  await toast(p, "Added to your calendar");
  assert.match(await p.getByLabel("Suggested reply").inputValue(), /3:00 pm/);
  const second = p.url();
  await p.goto(`/calendar?view=day&date=${klDay(1)}`);
  await p.getByText("Appointment: Klien Contoh").first().waitFor();
  await p.goto(second, { waitUntil: "networkidle" });
  await p.getByRole("link", { name: "Open lead" }).click();
  await p.waitForURL(/leads\/[0-9a-f-]{36}/);
  await p.getByRole("link", { name: "WhatsApp chat" }).click();
  await p.waitForURL(second);
  await p.getByRole("button", { name: "Personal chat" }).click();
  await p.getByRole("alertdialog").getByRole("button", { name: "Delete chat" }).click();
  await p.waitForURL(/\/assistant$/);
  await says("60133334444", "Hai", "AD-1");
  await open("/assistant");
  assert.equal(await p.getByRole("link", { name: /Klien Contoh/ }).count(), 0);
  // The page behind the ad records the lead before WhatsApp opens
  await p.getByRole("button", { name: "Create link" }).click();
  await toast(p, "Link ready");
  const adUrl = await p.getByRole("region", { name: "Link for your Facebook ad" }).getByRole("link", { name: "Open" }).getAttribute("href");
  const visitor = await newPage(undefined, { viewport: { width: 375, height: 812 } });
  let opened = "";
  await visitor.route("https://wa.me/**", (r) => { opened = r.request().url(); return r.fulfill({ body: "WhatsApp" }); });
  await visitor.goto(adUrl, { waitUntil: "networkidle" });
  await visitor.getByText("Lebih 8 tahun pengalaman").waitFor();
  assert.ok(await visitor.locator('img[src="/ikhwan-arif.jpg"]').evaluate((i) => i.naturalWidth > 0), "the photo loads for someone who is signed out");
  const cityFrame = () => visitor.locator("[data-pixel-city]").evaluate((c) => c.toDataURL());
  const firstFrame = await cityFrame(); await visitor.waitForTimeout(400);
  assert.notEqual(await cityFrame(), firstFrame, "the pixel city moves");
  await visitor.emulateMedia({ reducedMotion: "reduce" }); await visitor.waitForTimeout(200);
  const stillFrame = await cityFrame(); await visitor.waitForTimeout(400);
  assert.equal(await cityFrame(), stillFrame, "and holds still for people who ask for less motion");
  await visitor.emulateMedia({ reducedMotion: null });
  await shot(visitor, "ad-page");
  for (const width of [320, 375, 820, 1280]) { await visitor.setViewportSize({ width, height: 900 }); assert.equal(await visitor.evaluate(() => document.documentElement.scrollWidth > innerWidth || [...document.querySelectorAll("main *")].some((e) => e.getBoundingClientRect().right > innerWidth + 1)), false, `ad page at ${width}`); }
  await shot(visitor, "ad-page-wide");
  await visitor.setViewportSize({ width: 375, height: 812 });
  await visitor.getByRole("button", { name: "Terus ke WhatsApp" }).click();
  await visitor.getByText("Sila isi nama anda").waitFor();
  await visitor.getByLabel("Nama").fill("Puan Contoh Iklan");
  await visitor.getByLabel("Nombor telefon").fill("013-222 3333");
  await visitor.getByLabel(/Hartanah/).fill("Teres di Semenyih");
  await visitor.getByRole("button", { name: "Terus ke WhatsApp" }).click();
  await visitor.waitForURL(/wa\.me/);
  assert.match(decodeURIComponent(opened), /saya Puan Contoh Iklan dari iklan Facebook\. Teres di Semenyih/);
  await open("/assistant?stage=Raw");
  const row = p.getByRole("listitem").filter({ hasText: "Puan Contoh Iklan" });
  await row.getByText("From your ad").waitFor();
  assert.equal(await row.getByRole("link", { name: "Open WhatsApp" }).getAttribute("href"), "https://wa.me/60132223333");
  await shot(p, "assistant-ad-lead");
  await p.getByRole("button", { name: "Close link" }).click();
  await toast(p, "Link closed");
  await visitor.goto(adUrl);
  await visitor.getByText("Halaman ini sudah ditutup").waitFor();
  await visitor.context().close();
  await open("/assistant");
  ok("assistant: the page behind the ad records a lead, then opens WhatsApp; a closed page takes none");
  // Categories, and a lead typed in by hand
  await p.getByRole("button", { name: "Add lead" }).click();
  const form = p.getByRole("dialog");
  await form.getByLabel("Name").fill("Encik Contoh Manual");
  await form.getByLabel("Phone number").fill("013-555 6666");
  await form.getByLabel("Note").fill("Teres contoh di Kajang");
  await form.getByRole("button", { name: "Save lead" }).click();
  await toast(p, "Lead added");
  await p.getByLabel("Category of Encik Contoh Manual").selectOption("Genuine");
  await toast(p, "Encik Contoh Manual: Genuine");
  await p.getByRole("link", { name: /^1\s*Genuine$/ }).click();
  await p.getByText("Showing Genuine").waitFor();
  assert.equal(await p.getByRole("link", { name: /Aminah Contoh/ }).count(), 0);
  await shot(p, "assistant-stages");
  await p.getByRole("link", { name: /Encik Contoh Manual/ }).click();
  await p.getByLabel("Note").fill("Nak jual cepat");
  await p.getByRole("button", { name: "Save note" }).click();
  await toast(p, "Note saved");
  await p.getByLabel("Category of Encik Contoh Manual").selectOption("Closed / Booked");
  await toast(p, "Encik Contoh Manual: Closed / Booked");
  await says("60135556666", "Salam, ini saya"); // the same number on WhatsApp joins the lead
  await p.reload({ waitUntil: "networkidle" });
  await p.getByText("Salam, ini saya").waitFor();
  assert.equal(await p.getByLabel("Note").inputValue(), "Nak jual cepat");
  ok("assistant: leads by category, one added by hand, WhatsApp messages join it");
  ok("assistant: meeting accepted into the calendar, lead linked, personal chat deleted for good");

  await open("/assistant/settings");
  await p.getByLabel("How your service helps").fill("Gambar profesional dan iklan di portal hartanah.");
  await p.getByRole("button", { name: "Save", exact: true }).click();
  await toast(p, "Saved");
  await p.locator('[data-mode="Draft"]').waitFor();
  await shot(p, "assistant-settings");
  await setMode("Off");
  const quiet = asks.length;
  await says("60135556666", "Salam, saya owner di Nilai", "AD-1");
  await new Promise((r) => setTimeout(r, 7500));
  assert.deepEqual([asks.length, sent.length], [quiet, 4], "Off means off");
  ok("assistant: new instructions end Live, Off answers nobody");
  outside.close();
  await p.context().close();
}
await assistantFlow();
// ------------------------------------------------------------ property grades
// Telegram itself cannot be played here, so invented posts go through the real reader and grading, and are saved with the owner's own session
async function gradesFlow(p) {
  const { analyse, readRules, unitsOf } = await import("../src/lib/grading.ts"), { dealRow } = await import("../src/lib/deal.ts"), { planSearch, readHits } = await import("../src/lib/telegram-live.ts");
  const env = Object.fromEntries((await readFile(new URL("../.env.local", import.meta.url), "utf8")).split("\n").filter((l) => l.includes("=")).map((l) => l.split(/=(.*)/).slice(0, 2)));
  assert.match(env.NEXT_PUBLIC_SUPABASE_URL, /127\.0\.0\.1|localhost/);
  const jar = (await p.context().cookies()).filter((c) => /auth-token/.test(c.name)).sort((a, b) => a.name.localeCompare(b.name)).map((c) => c.value).join("");
  const token = Buffer.from(decodeURIComponent(jar).replace(/^base64-/, ""), "base64url").toString().match(/"access_token":"([^"]+)"/)[1];
  const save = async (price, back) => {
    const now = Math.floor(Date.now() / 1000), post = (id, rm, agent, ago) => ({ id, date: now - ago * 86400, chat: { id: agent, title: `Channel Gred ${agent}`, username: `gred_${agent}`, group: false, linkable: true }, text: `FOR SALE\nApartment Residensi Gred Contoh, Shah Alam\nHarga RM ${rm.toLocaleString("en-US")}\nBuilt-up 850 sqft\n3 bilik 2 bilik air\nFreehold\nEjen 012-${3000000 + agent}` });
    const plan = planSearch("shah alam"), hits = readHits([post(price, price, 1, back), ...[370, 380, 385, 390, 395, 400].map((k, i) => post(i + 1, k * 1000, 10 + i, 3))], plan).good, units = unitsOf(hits), h = hits.find((x) => x.price === price);
    const sales = [396000, 398000, 400000, 402000, 404000].map((v) => ({ scheme: "RESIDENSI GRED CONTOH", road: null, category: "Condominium", tenure: "Freehold", land_sqft: null, built_up_sqft: 850, price: v, dated: klDay(-60), source_name: "NAPIC", source_url: null, adjusted: v, scope: "Project", basis: "Built-up", project: "gredcontoh" }));
    const r = await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/rpc/save_deals`, { method: "POST", headers: { apikey: env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify({ p_rows: [dealRow(h, analyse(h, { sales, asks: [] }, hits, units, readRules(null), Date.now()), { ...units.get(h.key), key: "e2e-home" })], p_drop: 5, p_max: 1450000 }) });
    assert.equal(r.status, 200, await r.text());
  };
  await save(378000, 9); await save(325000, 1);
  await p.goto("/alerts"); await p.getByText(/Upgraded to Grade A.*Residensi Gred Contoh/).waitFor(); await p.getByText(/RM.325,000, was RM.378,000, 18\.75% below transaction value/).waitFor();
  await p.goto("/radar"); await p.getByRole("region", { name: "Grade A from Telegram" }).getByRole("link", { name: /Residensi Gred Contoh/ }).click();
  const panel = p.getByRole("dialog"); await panel.getByText(/18\.75% lebih rendah daripada anggaran nilai/).waitFor(); await panel.getByText("RM 340,000", { exact: true }).first().waitFor(); await panel.getByRole("region", { name: "Price history" }).waitFor();
  // Prices read on a property site and typed in are saved, and the database then gives them back for this home
  const seen = panel.getByRole("form", { name: "Add prices you see" }), add = seen.getByRole("button", { name: /^Add/ });
  assert.match(await seen.getByLabel("Project").inputValue(), /Residensi Gred Contoh/i); assert.equal(await seen.getByLabel(/^Built-up size/).inputValue(), "850");
  await seen.getByLabel(/asking prices/).fill("391k, 392,000 murah"); await seen.getByText("Not a price: murah").waitFor(); assert.ok(await add.isDisabled());
  await seen.getByLabel(/asking prices/).fill("391k, 392,000 0.393m"); await seen.getByText("Open the site they come from first.").waitFor(); assert.ok(await add.isDisabled());
  const site = seen.getByRole("link", { name: "PropertyGuru" }); assert.match(await site.getAttribute("href"), /site%3Apropertyguru\.com\.my/);
  await site.evaluate((e) => { e.addEventListener("click", (x) => x.preventDefault(), { once: true }); e.click(); }); // the site itself is not opened in a test
  await seen.getByRole("button", { name: /^Add 3 prices/ }).click(); await toast(p, "3 prices added");
  const market = await (await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/rpc/deal_market`, { method: "POST", headers: { apikey: env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify({ p_ads_days: 90, p_tol: 0.15, p_rows: [{ title: "Apartment Residensi Gred Contoh, Shah Alam", project_name: null, area: "Shah Alam", city: null, state: "Selangor", category: "Apartment", storeys: null, tenure: "Freehold", built_up_sqft: 850, land_sqft: null, asking_price: 325000, source_url: null }] }) })).json();
  assert.deepEqual(market[0].asks.map((x) => [x.source_name, x.price, x.scope]).sort((x, y) => x[1] - y[1]), [391000, 392000, 393000].map((x) => ["PropertyGuru", x, "Project"]));
  await seen.getByLabel(/asking prices/).fill("391000"); await seen.getByRole("button", { name: /^Add price/ }).click(); await toast(p, "already recorded");
  ok("grades: prices typed from a property site are checked, saved once and used for the same project");
  await shot(p, "grade-analysis"); await p.keyboard.press("Escape");
  const cards = p.locator("[data-deal]"); await cards.getByRole("button", { name: "Save", exact: true }).click(); await p.getByRole("button", { name: "Saved 1" }).waitFor();
  await p.getByRole("button", { name: /^Grade C/ }).click(); await p.getByText("No listing matches these filters.").waitFor(); await p.getByRole("button", { name: /^Grade A/ }).click(); await cards.waitFor();
  await p.goto("/alerts"); await p.getByRole("button", { name: "Clear Telegram alerts" }).click(); await p.getByText(/Residensi Gred Contoh/).waitFor({ state: "detached" });
  // The whole search is compared too: sold prices from the records, and a web search with the question ready
  const own = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString()).sub, sold = [410000, 420000, 430000].map((price, i) => ({ user_id: own, source: "Transaction", source_name: "NAPIC contoh", source_key: `semak-${i}`, category: "Double Storey Terrace", scheme: "BDR SEMAK INDAH", state: "Selangor", price, dated: klDay(-60) }));
  const put = await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/market_records`, { method: "POST", headers: { apikey: env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify(sold) }); assert.equal(put.status, 201, await put.text());
  await p.goto(`/master?q=${encodeURIComponent("bandar semak indah teres bawah 500k")}`); const check = p.getByRole("region", { name: "Price check" });
  await check.getByText("RM 420,000", { exact: true }).waitFor(); await check.getByText("Double storey terrace", { exact: true }).waitFor();
  const asked = new URL(await check.getByRole("link", { name: "Ask Google AI" }).getAttribute("href")).searchParams.get("q"); assert.match(asked, /Semak Indah.*Selangor.*PropertyGuru.*Double storey terrace RM.420,000/i); assert.ok(!/500/.test(asked));
  await shot(p, "price-check"); await p.goto("/master?q=ML-0001"); await p.getByRole("status").first().waitFor(); assert.equal(await p.getByRole("region", { name: "Price check" }).count(), 0);
  ok("price check: a search shows what homes sold for and opens a web search with the question ready");
  await p.goto("/settings"); const limit = p.getByLabel("Below transaction value, at least").first(); await limit.fill("2"); await p.getByRole("button", { name: "Save limits" }).click(); await p.getByText("Grade A cannot be easier").waitFor();
  await limit.fill("20"); await p.getByRole("button", { name: "Save limits" }).click(); await toast(p, "Grade limits saved"); await p.getByRole("button", { name: "Use the usual limits" }).click(); await toast(p, "Back to the usual limits");
  ok("grades: a price cut upgrades a home to A, one alert, radar, analysis, filters, save and limits");
}
await gradesFlow(page);
// ------------------------------------------------------------ backup
await page.goto("/settings");
const [saved] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download backup" }).click()]);
assert.match(saved.suggestedFilename(), /^hartaos-backup-\d{4}-\d\d-\d\d\.json$/);
const backup = JSON.parse(await readFile(await saved.path(), "utf8"));
assert.equal(backup.records, Object.values(backup.tables).reduce((n, rows) => n + rows.length, 0));
assert.ok(backup.tables.properties.length && backup.tables.leads.length && backup.tables.master_listings.length);
assert.ok(backup.tables.deal_grades.length === 1 && backup.tables.deal_history.length === 2);
assert.ok(backup.tables.assistant_chats.length && backup.tables.assistant_messages.length && !backup.tables.assistant_settings);
assert.ok(!backup.tables.telegram_bots && !backup.tables.submission_links && Object.values(backup.tables).flat().every((r) => !r.demo));
await toast(page, "Backup downloaded");
await page.route("**/rest/v1/leads*", (r) => r.fulfill({ status: 500, body: "{}" }));
await page.getByRole("button", { name: "Download backup" }).click();
await toast(page, "no file was saved");
await page.unroute("**/rest/v1/leads*");
problems.splice(0, problems.length, ...problems.filter((x) => !(x.includes("/settings") && x.includes("500"))));
ok("backup holds every real record and no keys; a failed read saves no file");

// ------------------------------------------------------------ small screens
const overflows = [];
// Visible things that stick out past the edge of the screen, leaving out rows that scroll sideways
const cutOff = () => [...document.querySelectorAll("main *")].filter(e=>{const r=e.getBoundingClientRect();if(!r.width||!r.height||(r.left>=-1&&r.right<=innerWidth+1))return false;for(let p=e;p&&p!==document.body;p=p.parentElement){const o=getComputedStyle(p);if(p!==e&&/auto|scroll|hidden|clip/.test(o.overflowX)||o.position==="absolute"&&o.clip!=="auto"||o.clipPath==="inset(50%)")return false}return true}).map(e=>e.tagName+" "+(e.textContent||"").trim().slice(0,40)).slice(0,3);
const sizes = { small: { width: 320, height: 568 }, phone: { width: 375, height: 812 }, tablet: { width: 820, height: 1180 } };
await Promise.all(Object.entries(sizes).map(async ([name, viewport]) => {
  const p = await newPage(state, { viewport, hasTouch: true });
  for (const path of ["/dashboard", "/matching", "/deals", "/wanted", "/alerts", "/master", "/master?q=kajang", "/master?view=cards&tenure=Freehold", "/master/new", "/master/import", "/master/telegram", "/telegram?q=setiawangsa", "/master/submissions", "/radar", "/radar/data", radarListing, submitLink, "/advertising", "/advertising/templates", `${listing}/advertise`, "/master/duplicates", "/master/agents", "/master/agents/60198887777", listing, "/properties", "/properties?view=table", property, "/properties/new", "/leads", buyer, "/leads/new", "/tasks?view=upcoming", "/assistant", assistantChat, "/assistant/practice", "/assistant/settings", "/calendar", "/calendar?view=week", "/calendar?view=day", "/reports", "/team", "/settings"]) {
    await p.goto(path);
    await p.locator("main h1").waitFor();
    const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (over > 0) overflows.push(`${name} ${path} by ${over}px`);
    const cut = await p.evaluate(cutOff);
    if (cut.length) overflows.push(`${name} ${path} cuts off ${cut.join(" | ")}`);
    await shot(p, `${name}-${path.replace(APP, "").replace(/[0-9a-f-]{36}/, "detail").replace(/\W+/g, "-").slice(1)}`);
  }
  await p.getByLabel("Open menu").click();
  await p.getByRole("dialog").getByRole("link", { name: "Reports" }).click();
  await p.waitForURL(/reports/);
  await p.context().close();
}));
assert.deepEqual(overflows, []);
ok("small phone, phone and tablet: no page overflows or cuts anything off, menu works");

// ------------------------------------------------------------ deletes and account security
await page.goto(property);
const photoUrl = await page.locator('img[alt*="photo 1"]').getAttribute("src");
assert.equal((await fetch(photoUrl.split("?")[0])).ok, false, "photo needs a signed link");
await page.getByRole("button", { name: "Delete" }).click();
await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
await page.waitForURL(/\/properties$/);
assert.equal((await fetch(photoUrl)).ok, false, "photo file is gone");
await page.goto(property);
await page.getByText("Record not found").first().waitFor();
await page.goto("/master?q=harmoni");
await page.getByText("0 listings found").waitFor();
await page.goto(listing);
await page.getByRole("button", { name: "Delete", exact: true }).click();
await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
await page.waitForURL(/\/master$/);
assert.equal((await fetch(agentPhoto)).ok, false, "photo of a co-agent listing is gone");
await page.goto(tenant);
await page.getByRole("button", { name: "Delete" }).click();
await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
await page.waitForURL(/\/leads$/);
ok("property (with photo files) and lead deleted after confirmation");

// ------------------------------------------------------------ team
{
  await page.goto("/team", { waitUntil: "networkidle" });
  await page.getByLabel("Member's email").fill("Ali@example.com");
  await page.getByRole("button", { name: "Create link" }).click();
  const invite = await page.getByLabel("Link to send").inputValue();
  assert.match(invite, /\/join\/[0-9a-f]{64}$/);
  await page.getByText("Waiting to join").waitFor();
  await shot(page, "team");
  const ali = await newPage();
  await ali.goto(invite, { waitUntil: "networkidle" });
  await shot(ali, "join");
  await ali.getByLabel("Full name").fill("Ali Contoh");
  await ali.getByLabel("Password").fill("ali-password-1");
  await ali.getByRole("button", { name: "Create account" }).click();
  await ali.waitForURL(/\/telegram$/);
  await ali.getByText("Step 1 of 2").waitFor();
  assert.equal(await ali.getByRole("link", { name: "Team", exact: true }).count(), 0);
  assert.equal(await ali.getByRole("link", { name: "Owner Assistant" }).count(), 0);
  for (const path of ["/team", "/assistant", "/assistant/settings", "/assistant/practice"]) { await ali.goto(path); await ali.waitForURL(/\/dashboard$/); }
  await ali.goto("/master"); await ali.getByRole("heading", { name: "Smart Search" }).waitFor();
  assert.ok(!(await ali.locator("main").innerText()).includes("Harmoni"), "a member sees none of the owner's listings");
  await ali.goto(listing); await ali.getByRole("heading", { name: /not found/i }).waitFor();
  // Two people on one computer: each account keeps its own Telegram connection
  await ali.goto("/telegram", { waitUntil: "networkidle" });
  await ali.evaluate(() => localStorage.setItem("hartaos-telegram-app", JSON.stringify({ id: 1, hash: "a".repeat(32) })));
  await ali.reload({ waitUntil: "networkidle" }); await ali.getByText("Step 1 of 2").waitFor();
  const twice = await newPage(); await twice.goto(invite); await twice.getByText("This link no longer works").waitFor(); await twice.context().close();
  ok("team: a member joins by link, sees only their own records and none of the owner's tools");

  await page.reload({ waitUntil: "networkidle" });
  await page.getByText("Ali Contoh").first().waitFor();
  await shot(page, "team-member");
  await page.getByRole("button", { name: "New password link" }).click();
  const reset = await page.getByLabel("Link to send").inputValue();
  await page.keyboard.press("Escape");
  const signIn = async (password) => { await ali.goto("/login", { waitUntil: "networkidle" }); await ali.getByLabel("Email").fill("ali@example.com"); await ali.getByLabel("Password").fill(password); await ali.getByRole("button", { name: "Sign in" }).click(); };
  await ali.goto(reset, { waitUntil: "networkidle" });
  await ali.getByLabel("Password").fill("ali-password-2");
  await ali.getByRole("button", { name: "Save and sign in" }).click();
  await ali.waitForURL(/\/dashboard$/);
  await page.getByRole("button", { name: "Pause access" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Pause access" }).click();
  await page.getByRole("button", { name: "Allow again" }).waitFor();
  await ali.goto("/leads"); await ali.waitForURL(/\/login/); // signed out at once, without going round in circles
  await signIn("ali-password-2"); await toast(ali, "Your access is paused");
  await page.getByRole("button", { name: "Allow again" }).click();
  await page.getByRole("button", { name: "New password link" }).waitFor();
  await signIn("ali-password-1"); await toast(ali, "Email or password is incorrect.");
  await signIn("ali-password-2"); await ali.waitForURL(/\/dashboard$/);
  await ali.context().close();
  ok("team: new password link, pause signs a member out, allow lets them back in");
}

await page.getByLabel("Sign out").click();
await page.waitForURL(/\/login$/);
await page.getByRole("heading", { name: "Sign in" }).waitFor();
assert.equal(await page.getByLabel("Full name").count(), 0, "registration is closed");
await page.goto("/dashboard");
assert.match(page.url(), /\/login/);
await page.goto("/forgot-password");
await page.getByLabel("Email").fill(EMAIL);
await page.getByRole("button", { name: "Send reset link" }).click();
await page.getByText(/reset link is on its way/).waitFor();
let link;
for (let i = 0; i < 20 && !link; i++) {
  const { messages } = await (await fetch(`${MAIL}/api/v1/messages`)).json();
  if (messages?.[0]) link = (await (await fetch(`${MAIL}/api/v1/message/${messages[0].ID}`)).json()).Text.match(/https?:\/\/\S+verify\S+/)?.[0]?.replace(/[)\]]+$/, "");
  else await new Promise((r) => setTimeout(r, 300));
}
await page.goto(link);
await page.waitForURL(/reset-password/);
await page.getByLabel("New password", { exact: true }).fill("second-password-2");
await page.getByLabel("Confirm new password").fill("second-password-2");
await page.getByRole("button", { name: "Change password" }).click();
await page.waitForURL(/dashboard/);
await page.getByLabel("Sign out").click();
await page.waitForURL(/\/login$/);
await page.getByLabel("Email").fill(EMAIL);
await page.getByLabel("Password").fill("first-password-1");
await page.getByRole("button", { name: "Sign in" }).click();
await toast(page, "Email or password is incorrect.");
await page.getByLabel("Password").fill("second-password-2");
await page.getByRole("button", { name: "Sign in" }).click();
await page.waitForURL(/dashboard/);
ok("sign out, registration closed, password reset by email, sign in");

await browser.close();
const real = problems.filter((p) => !/status of 404/.test(p));
assert.deepEqual(real, [], "browser errors");
console.log("\nAll end-to-end checks passed.");
