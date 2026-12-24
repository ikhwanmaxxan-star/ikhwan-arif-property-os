import assert from "node:assert/strict";
import { test } from "node:test";
import { narrow, statusOf } from "../src/lib/board.ts";
import { changed, findOrigins, mark, postIds, readOwnPost } from "../src/lib/own-channel.ts";

// Every advertisement here is invented
const now = Date.UTC(2026, 11, 24) / 1000, ad = "FOR SALE :\n\nPangsapuri Contoh Indah, Cheras\n\nASKING PRICE : RM 210,000 NEGO\n\n750 sqft\n3 bilik 2 bilik air\nFreehold";
const read = (text, more = {}) => readOwnPost({ id: 77, date: now - 86400, text, forwarded: false, ...more }, "ContohListing", "Contoh Listing", now);

test("own channel: a post for sale is available until it says otherwise", () => {
  const [r] = read(ad);
  assert.deepEqual([r.fields.availability, r.fields.source_key, r.fields.source_url, r.fields.asking_price, r.fields.category], ["Available", "u:https://t.me/contohlisting/77", "https://t.me/ContohListing/77", "210000", "Apartment"]);
  assert.equal(read(`BOOKED ❌❌❌\n${ad}`)[0].fields.availability, "Reserved");
  assert.equal(read(`REOPEN\n${ad}`)[0].fields.availability, "Available");
  assert.equal(read(`NOT AVAILABLE ❌❌❌\n${ad}`)[0].fields.availability, "Withdrawn");
  assert.equal(read(ad, { date: now - 400 * 86400 })[0].fields.availability, "Recheck Required");
});
test("own channel: greetings, photos without words and other people's posts are left out", () => {
  for (const x of [read("Selamat pagi semua"), read(""), read(ad, { forwarded: true }), read("WTB apartment Cheras budget 250k")]) assert.deepEqual(x, []);
});
test("own channel: only posts whose wording changed are sent again", () => {
  const rows = read(ad), known = { [rows[0].fields.source_key]: mark(rows[0].fields.description, "Available") };
  assert.deepEqual(changed(rows, known), []);
  assert.equal(changed(read(`BOOKED\n${ad}`), known).length, 1);
  assert.deepEqual(changed(rows, {}), []);
  assert.equal(changed(readOwnPost({ id: 77, date: now - 86400, text: ad, forwarded: false }, "ContohListing", "Contoh Listing", now, "Sold"), known).length, 1);
  assert.deepEqual(postIds({ "u:https://t.me/a/5": "", "u:https://t.me/a/9#2": "", "u:https://t.me/a/9": "" }), [9, 5]);
});

test("own channel: the original post decides for its replies", async () => {
  const post = (id, text, more = {}) => ({ id, date: now - 86400, text, forwarded: false, ...more }), again = "REOPEN\n\nApartment Contoh Kepong\n\nRM 180,000";
  const all = [post(10, `BOOKED ❌❌❌\n${ad}`), post(20, ad), post(30, "", { album: "g" }), post(31, `SOLD XXX\n${ad}`, { album: "g" }), post(40, again, { reply: 10 }), post(50, "BOOKED\nApartment Contoh", { reply: 20 }), post(60, "SOLD OUT ❌ terima kasih semua")];
  const news = [post(101, again, { reply: 10 }), post(102, again, { reply: 20 }), post(103, again, { reply: 30 }), post(104, again, { reply: 40 }), post(105, again, { reply: 99 }), post(106, again, { reply: 50 }), post(107, again), post(108, again, { reply: 60 })];
  const asked = [], fetch = async (ids) => { asked.push(...ids); return all.filter((p) => ids.includes(p.id)); };
  const o = await findOrigins(news, fetch);
  assert.deepEqual(news.map((p) => readOwnPost(p, "ContohListing", "Contoh Listing", now, o.get(p.id))[0].fields.availability),
    ["Reserved", "Available", "Sold", "Reserved", "Recheck Required", "Available", "Available", "Sold"]);
  assert.equal(new Set(asked).size, asked.length, "each post is asked for once");
});
test("own channel: every way the owner writes booked, sold and on hold", () => {
  for (const [line, want] of [["SOLD XXX", "Sold"], ["SOLD XXXX", "Sold"], ["SOLD Z❌❌❌❌", "Sold"], ["BOOKED XXX ", "Reserved"], ["BOOKED ❌❌❌LOAN APPROVED ✅✅✅", "Reserved"], ["BOOKED BY OTHER AGENT ❌❌❌", "Reserved"], ["BOOKED BY OTHERS", "Reserved"],
    ["OWNER INFORM BOOKED BY OTHER AGENT ❌❌❌", "Reserved"], ["NOT AVAILABLE XXX", "Withdrawn"], ["HOLD FOR SALE. OWNER BARU AMBIL TENANT ⛔️⛔️⛔️", "Reserved"], ["HOLD FOR SALE Until OCT 2025❌❌❌❌", "Reserved"], ["OWNER HOLD SALE", "Reserved"], ["OWNER HOLD FOR SALE 😀😀😀", "Reserved"],
    ["OWNER HOLD PENJUALAN ❌❌❌", "Reserved"], ["OWNER HOLD baru ambil tenant ❌❌❌", "Reserved"], ["Tenanted", "Available"], ["2 reserved carparks", "Available"], ["Reserved parking 2", "Available"], ["Freehold Malay Reserved", "Available"], ["Rented by students RM1,500", "Available"], ["HOLDING cost rendah", "Available"]])
    assert.equal(read(`${line}\n\n${ad}`)[0].fields.availability, want, line);
  assert.equal(read(`SOLD Z❌❌❌\n\n${ad}`)[0].fields.title, "Pangsapuri Contoh Indah, Cheras");
});

const row = (code, category, price, more = {}) => ({ code, title: `${category} Contoh ${code}`, category, transaction_type: "For Sale", area: "Cheras", city: null, state: "Kuala Lumpur", asking_price: price, rental_price: null, bedrooms: 3, bathrooms: 2, built_up_sqft: 800, land_sqft: null, tenure: "Freehold", offer: null, availability: "Available", source_url: null, posted_on: "2026-12-01", ...more });
const rows = [row("a", "Flat", 150000), row("b", "Apartment", 200000), row("c", "Condominium", 450000, { area: "Kajang", state: "Selangor" }), row("d", "Double Storey Terrace", 520000, { availability: "Reserved" }), row("e", "Shoplot", 900000), row("f", null, 100000),
  row("g", "Apartment", null, { transaction_type: "For Rent", rental_price: 1500 }), row("h", "Bungalow", 1600000, { availability: "Recheck Required" })];
const codes = (p) => narrow(rows, p).rows.map((r) => r.code).join("");
test("agents' page: by status, type, price, area and words", () => {
  assert.equal(codes({}), "abcef");
  assert.equal(codes({ status: "booked" }), "d"); assert.equal(codes({ status: "ask" }), "h"); assert.equal(codes({ status: "all" }), "abcdefh");
  assert.equal(codes({ type: "flat" }) + codes({ type: "condo" }) + codes({ type: "commercial" }) + codes({ type: "landed", status: "all" }), "acedh");
  assert.equal(codes({ price: "0-200" }), "af"); assert.equal(codes({ price: "200-300" }), "b"); assert.equal(codes({ price: "1500-", status: "all" }), "h");
  assert.equal(codes({ deal: "rent" }), "g"); assert.equal(codes({ deal: "rent", price: "1-2" }), "g");
  assert.equal(codes({ area: "Kajang" }), "c"); assert.equal(codes({ q: "cheras apartment bawah 300k" }), "b"); assert.equal(codes({ q: "kajang" }), "c"); assert.equal(codes({ price: "rubbish" }), codes({ price: "0-" }));
  const n = narrow(rows, { type: "flat" });
  assert.deepEqual([n.types.apartment, n.anyType, n.statuses[""], n.statuses.all], [1, 5, 1, 1]);
  assert.equal(statusOf(rows[3]), "Booked");
});
