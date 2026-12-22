import assert from "node:assert/strict";
import { test } from "node:test";
import { draftsFromSheet, draftsFromText, guessMapping, IMPORT_FIELDS, parseCsv, sheetFromJson, splitListings, TEMPLATE, toSheet } from "../src/lib/import.ts";

const load = (csv, d) => { const s = toSheet("x", parseCsv(csv)); return draftsFromSheet(s, guessMapping(s.headers), d); };

test("csv: quotes, line breaks, separators, title rows", () => {
  assert.deepEqual(parseCsv('\uFEFFa,b\r\n"x, ""y""","1\n2"\r\n'), [["a", "b"], ['x, "y"', "1\n2"]]);
  assert.deepEqual(parseCsv("a;b\n1;2,5"), [["a", "b"], ["1", "2,5"]]);
  assert.deepEqual(toSheet("s", [["My listings", null], [null], ["Nama", "Harga"], ["A", 1], [null, null]]), { name: "s", headers: ["Nama", "Harga"], rows: [["A", 1]] });
});
test("headings in English and Malay", () => {
  assert.deepEqual(guessMapping(["Nama", "Harga (RM)", "Lokasi", "Bilik", "Bilik Air", "No Telefon", "Bumi?", "Colour", "Price"]), ["title", "asking_price", "area", "bedrooms", "bathrooms", "agent_phone", "bumi_status", "", ""]);
  assert.deepEqual(guessMapping(TEMPLATE).filter((x) => !x), [], "every template heading is recognised");
  assert.deepEqual(guessMapping(["Name", "Agent", "Phone"]), ["title", "agent_name", "agent_phone"]);
  assert.equal(new Set(IMPORT_FIELDS.map((f) => f.key)).size, IMPORT_FIELDS.length);
});
test("values as people write them", () => {
  const [r] = load(`Property name,Type,Price,Built up,Land size,Bed,Tenure,Contact,COA,Boleh iklan,Status,Date,Link,Furnishing,State
Taman Contoh,semi-d,RM1.2M nego,"2,400 sqft",40x80,4+1,FH,0123456789 / 0198888888,yes,,booked,5/12/2026,t.me/abc/9,ff,KL`);
  assert.equal(r.error, undefined);
  for (const [k, v] of Object.entries({ category: "Semi-Detached", asking_price: "1200000", built_up_sqft: "2400", land_sqft: "3200", land_dimensions: "40 x 80", bedrooms: "4", tenure: "Freehold", agent_phone: "0123456789",
    coa_status: "COA Allowed", availability: "Reserved", posted_on: "2026-12-05", source_url: "https://t.me/abc/9", furnishing: "Fully Furnished", state: "Kuala Lumpur", transaction_type: "For Sale" })) assert.equal(r.fields[k], v, k);
  assert.equal(r.fields.ad_permission, undefined, "co-agency never implies advertising");
});
test("excel numbers: dates and a phone without its leading zero", () => {
  const s = toSheet("x", [["Name", "Title", "Phone", "Date", "Rent"], ["", "Studio Kajang", 123456789, new Date("2026-12-01T00:00:00Z"), 1500]]);
  const [r] = draftsFromSheet(s, ["", "title", "agent_phone", "posted_on", "rental_price"]);
  assert.deepEqual([r.fields.agent_phone, r.fields.posted_on, r.fields.rental_price, r.fields.transaction_type], ["0123456789", "2026-12-01", "1500", "For Rent"]);
});
test("nothing is invented", () => {
  const [a, b, c] = load("Title,Price,Tenure,Date,Bedrooms\nUnit A,call me,99 tahun?,31/02/2026,many\n,500000,,,\nUnit C,-,n/a,,", { transaction_type: "For Sale" });
  assert.deepEqual(Object.keys(a.fields).sort(), ["source_key", "title", "transaction_type"]);
  for (const w of ["Asking price not understood", "Tenure not understood", "Date posted not understood", "Bedrooms not understood", "No price"]) assert.ok(a.review.some((x) => x.startsWith(w)), w);
  assert.equal(b.error, "No property name");
  assert.ok(!c.review.some((x) => /understood/.test(x)), "blank markers are simply blank");
  assert.equal(load("Title,Area\nUnit A,Cheras")[0].error, "Does not say sale or rent");
});
test("one price column for sale and rent", () => {
  const [a, b] = load("Title,Sale or rent,Price\nUnit A,Sewa,1800\nUnit B,Jual,480k");
  assert.deepEqual([a.fields.rental_price, a.fields.asking_price], ["1800", undefined]);
  assert.deepEqual([b.fields.asking_price, b.fields.transaction_type], ["480000", "For Sale"]);
});
test("full text fills blanks but never overrides a column", () => {
  const [r] = load('Price,Message\n600000,"Condo Wangsa Maju\nRM650k\n3R2B FH"');
  assert.deepEqual([r.fields.asking_price, r.fields.bedrooms, r.fields.tenure, r.fields.title, r.fields.area], ["600000", "3", "Freehold", "Condo Wangsa Maju", "Wangsa Maju"]);
});
test("repeats: a link survives a price change, similar units stay separate", () => {
  const key = (csv) => load(csv).map((r) => r.fields.source_key);
  const [a] = key("Title,Price,Link\nUnit A,500k,https://t.me/x/1?single"), [b] = key("Title,Price,Link\nUnit A,450k,https://t.me/x/1");
  assert.equal(a, b);
  const [c, d, e] = key("Title,Price,Date\nUnit A,500k,1/12/2026\nUnit A,480k,1/12/2026\nUnit A,500k,3/12/2026");
  assert.notEqual(c, d); assert.equal(c, e);
  const [f, g] = key("Title,Price,Link\nUnit A,500k,https://t.me/x/1\nUnit B,600k,https://t.me/x/1");
  assert.notEqual(f, g, "two properties in one message");
});
test("json", () => {
  const s = sheetFromJson("x", '{"count":1,"listings":[{"title":"Unit A","price":500000,"tags":["a","b"]},{"title":"Unit B","area":"Kajang"}]}');
  assert.deepEqual(s.headers, ["title", "price", "tags", "area"]);
  assert.equal(s.rows[1][3], "Kajang");
  assert.throws(() => sheetFromJson("x", '{"name":"c","messages":[]}'), /Telegram chat export/);
  assert.throws(() => sheetFromJson("x", "[1,2]"), /No list/); assert.throws(() => sheetFromJson("x", "{"), /damaged/);
});
test("pasted messages are split", () => {
  const tg = "Contoh Channel, [5/12/2026 3:14 PM]\nCondo Wangsa Maju\nRM480k\n\n3R2B\n\nContoh Channel, [6/12/2026 9:00 AM]\nTeres Kajang RM450k";
  const [a, b, ...rest] = draftsFromText(tg);
  assert.equal(rest.length, 0);
  assert.deepEqual([a.fields.title, a.fields.posted_on, a.fields.source_channel, a.fields.bedrooms], ["Condo Wangsa Maju", "2026-12-05", "Contoh Channel", "3"]);
  assert.equal(b.fields.posted_on, "2026-12-06");
  assert.equal(splitListings("A RM1m\n-----\nB RM2m\n\n\nC RM3m").length, 3);
  assert.equal(splitListings("Condo\n1. Near LRT\n2. Pool\nRM400k").length, 1, "a numbered feature list is one listing");
});
test("several properties in one message", () => {
  const r = draftsFromText("Listing Cheras for sale\n1. Condo A RM400k 3R2B\n2. Condo B RM500k 2R1B\nCall Ali 012-345 6789");
  assert.deepEqual(r.map((x) => [x.fields.title, x.fields.asking_price, x.fields.bedrooms, x.fields.area, x.fields.agent_phone]), [["Condo A RM400k 3R2B", "400000", "3", "Cheras", "012-345 6789"], ["Condo B RM500k 2R1B", "500000", "2", "Cheras", "012-345 6789"]]);
  assert.ok(r[0].review.includes("Split from a message with several properties."));
});
