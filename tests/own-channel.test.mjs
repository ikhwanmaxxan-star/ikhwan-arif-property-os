import assert from "node:assert/strict";
import { test } from "node:test";
import { narrow, statusOf } from "../src/lib/board.ts";
import { changed, postIds, readOwnPost, sameText } from "../src/lib/own-channel.ts";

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
  const rows = read(ad), known = { [rows[0].fields.source_key]: sameText(rows[0].fields.description) };
  assert.deepEqual(changed(rows, known), []);
  assert.equal(changed(read(`BOOKED\n${ad}`), known).length, 1);
  assert.deepEqual(changed(rows, {}), []);
  assert.deepEqual(postIds({ "u:https://t.me/a/5": "", "u:https://t.me/a/9#2": "", "u:https://t.me/a/9": "" }), [9, 5]);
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
