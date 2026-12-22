// Start the app with TELEGRAM_API_URL=http://127.0.0.1:3999: this file plays the part of Telegram.
// End-to-end run against a FRESH local Supabase (supabase db reset) and a running app.
//   APP_URL=http://localhost:3000 MAIL_URL=http://127.0.0.1:54324 node tests/e2e.mjs
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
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
  await p.getByLabel("Search the Master List").fill("Kajang teres");
  await p.getByRole("search").getByRole("button", { name: "Search", exact: true }).click();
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
  assert.match((await send(dm("Tele Contoh condo Sentul\nRM395k 3R2B", origin))).text, /1 price updated/);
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
  await send(post(12, "Selamat pagi semua"));
  await p.goto("/master?q=saluran");
  await p.getByText("1 listing found").waitFor();
  await p.getByText("RM 370,000").locator("visible=true").first().waitFor();
  await p.goto("/master/telegram", { waitUntil: "networkidle" });
  await p.getByText("Allowed by Ali, WhatsApp").waitFor();
  await shot(p, "telegram");
  await p.getByRole("button", { name: "Pause" }).click();
  await toast(p, "Channel paused");
  await send(post(13, "Saluran Contoh dua Nilai RM300k"));
  await p.getByRole("button", { name: "Remove" }).click();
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
const [property, { buyer, tenant }, listing] = await Promise.all([propertyFlow(), leadFlow(), masterFlow()]);
await Promise.all([importFlow(), telegramFlow(), duplicateFlow(), advertiseFlow(property, listing)]);

await page.goto("/master?q=harmoni");
await page.getByRole("link", { name: /Residensi Harmoni/ }).locator("visible=true").first().click();
await page.waitForURL(property);
ok("own listing appears in the Master List and opens the original");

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
const counts = async () => (await page.getByLabel("Task lists").innerText()).replace(/\s+/g, " ").trim();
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

// ------------------------------------------------------------ small screens
const overflows = [];
const sizes = { phone: { width: 375, height: 812 }, tablet: { width: 820, height: 1180 } };
await Promise.all(Object.entries(sizes).map(async ([name, viewport]) => {
  const p = await newPage(state, { viewport, hasTouch: true });
  for (const path of ["/dashboard", "/master", "/master?q=kajang", "/master?view=cards&tenure=Freehold", "/master/new", "/master/import", "/master/telegram", "/advertising", "/advertising/templates", `${listing}/advertise`, "/master/duplicates", "/master/agents", "/master/agents/60198887777", listing, "/properties", "/properties?view=table", property, "/properties/new", "/leads", buyer, "/leads/new", "/tasks?view=upcoming", "/calendar", "/calendar?view=week", "/calendar?view=day", "/reports", "/settings"]) {
    await p.goto(path);
    await p.locator("main h1").waitFor();
    const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (over > 0) overflows.push(`${name} ${path} by ${over}px`);
    await shot(p, `${name}-${path.replace(APP, "").replace(/[0-9a-f-]{36}/, "detail").replace(/\W+/g, "-").slice(1)}`);
  }
  await p.getByLabel("Open menu").click();
  await p.getByRole("dialog").getByRole("link", { name: "Reports" }).click();
  await p.waitForURL(/reports/);
  await p.context().close();
}));
assert.deepEqual(overflows, []);
ok("phone and tablet: no page overflows, menu works");

// ------------------------------------------------------------ deletes and account security
await page.goto(property);
const photoUrl = await page.locator('img[alt*="photo 1"]').getAttribute("src");
assert.equal((await fetch(photoUrl.split("?")[0])).ok, false, "photo needs a signed link");
await page.getByRole("button", { name: "Delete" }).click();
await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
await page.waitForURL(/\/properties$/);
assert.equal((await fetch(photoUrl)).ok, false, "photo file is gone");
assert.equal((await page.goto(property)).status() === 200 && (await page.getByText("Record not found").count()) === 0, false);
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
