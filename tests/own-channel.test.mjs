import assert from "node:assert/strict";
import { test } from "node:test";
import { narrow, statusOf } from "../src/lib/board.ts";
import { changed, findOrigins, follow, mark, photoOf, postIds, reader, readOwnPost } from "../src/lib/own-channel.ts";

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
  const rows = read(ad), known = { [rows[0].fields.source_key]: mark(rows[0].fields.description, "Available", 210000) };
  assert.deepEqual(changed(rows, known), []);
  assert.equal(changed(read(`BOOKED\n${ad}`), known).length, 1);
  assert.deepEqual(changed(rows, {}), []);
  assert.equal(changed(readOwnPost({ id: 77, date: now - 86400, text: ad, forwarded: false }, "ContohListing", "Contoh Listing", now, { status: "Sold" }), known).length, 1);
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
test("own channel: a revised price is the lowest one", async () => {
  const price = (l, more = {}, o) => readOwnPost({ id: 5, date: now, forwarded: false, text: `PRICE REDUCE\n\nBanglo Contoh Indah Nilai\n\n${l}`, ...more }, "C", "C", now, o)[0]?.fields;
  for (const [l, want] of [["RM 1,650,000 ➡️ 1,450,000", 1450000], ["RM 1.85mil NEGO ➡️ RM 1.78mil", 1780000], ["RM 530 NEGO ➡️ RM 525K", 525000], ["RM 1.42mil ➡️RM 1.28mil", 1280000], ["RM 299,000➡️RM 295,000  ✅✅✅", 295000], ["RM1.8mil ➡️ RM1.95mil", 1800000],
    ["RM 1,850,0000 NEGO ➡️ RM 1,600,000 ONO", 1600000], ["RM 600k → RM 585k → RM 570K", 570000], ["RM 999K ➡️ RM 850k NETT", 850000], ["RM 400,000 ➡️ CHEAPEST", 400000]]) assert.equal(price(l).asking_price, String(want), l);
  const rent = price("FOR RENT\nRM 1,800 ➡️ RM 1,600"); assert.deepEqual([rent.rental_price, rent.asking_price], ["1600", undefined]);
  // The original post was lowered again after this reply
  const now2 = [{ id: 5, date: now, forwarded: false, text: "PRICE REDUCE\n\nBanglo Contoh Indah Nilai\n\nRM 950,000 ➡️ RM 910,000", reply: 2 }];
  const o = await findOrigins(now2, async () => [{ id: 2, date: now, forwarded: false, text: "FOR SALE\n\n2 Storey Bungalow Contoh Indah, Nilai\n\nAsking Price: RM 899,000\n\n4919 sqft" }]);
  assert.equal(readOwnPost(now2[0], "C", "C", now, o.get(5))[0].fields.asking_price, "899000");
  assert.equal(price("RM 900,000", {}, { status: "open", sale: 95000 }).asking_price, "900000"); assert.equal(price("RM 900,000", {}, { status: "open", sale: 950000 }).asking_price, "900000");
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

test("own channel: a listing gets the photo below it, never one of another home", () => {
  const at = 1_700_000_000, p = (id, text, more = {}) => ({ id, date: at + id, text, forwarded: false, ...more });
  const pick = (id, ...list) => photoOf(id, (n) => list.find((x) => x.id === n))?.id ?? null;
  assert.equal(pick(1, p(1, "FOR SALE"), p(2, "", { photo: {}, album: "a" }), p(3, "", { photo: {}, album: "a" })), 2);
  assert.equal(pick(1, p(1, "FOR SALE", { photo: {} }), p(2, "", { photo: {} })), 1, "its own photo first");
  assert.equal(pick(1, p(1, "FOR SALE"), p(3, ""), p(4, "", { photo: {} })), 4, "a deleted post and a video in between");
  assert.equal(pick(1, p(1, "FOR SALE"), p(2, "FOR SALE 2"), p(3, "", { photo: {} })), null, "the photo belongs to the next listing");
  assert.equal(pick(1, p(1, "FOR SALE"), p(2, "", { photo: {}, album: "a" }), p(3, "FOR SALE 2", { photo: {}, album: "a" })), null, "an album with its own words");
  assert.equal(pick(1, p(1, "FOR SALE"), p(2, "", { photo: {}, forwarded: true })), null);
  assert.equal(pick(1, p(1, "FOR SALE"), { ...p(2, "", { photo: {} }), date: at + 9000 }), null, "hours later");
  assert.equal(pick(1, p(2, "", { photo: {} })), null, "the post was deleted");
});

test("own channel: marking an old post BOOKED or SOLD, or deleting it, is followed", async () => {
  const post = (id, text) => ({ id, date: now - 86400 * 3 + id, text, forwarded: false }), before = [1, 2, 3, 4, 5, 6, 7].map((id) => post(id, ad.replace("Indah", `Indah ${id}`)));
  const known = Object.fromEntries(before.flatMap((p) => readOwnPost(p, "ContohListing", "Contoh", now)).map((r) => [r.fields.source_key, mark(r.fields.description, r.fields.availability, r.fields.asking_price)]));
  const today = new Map([...before.filter((p) => p.id !== 5), post(8, ad.replace("Indah", "Baru"))].map((p) => [p.id, p]));
  today.set(2, post(2, `BOOKED ❌❌❌\n\n${before[1].text}`)); today.set(3, post(3, `SOLD\n\n${before[2].text}`));
  const reread = async (ids) => ids.flatMap((id) => today.get(id) ?? []), saved = [], gone = [];
  const io = { reread, read: reader("ContohListing", "Contoh", reread), history: async (_, after) => { const posts = [...today.values()].filter((p) => p.id > after); return { posts, lowest: Math.min(...posts.map((p) => p.id)) }; }, save: async (rows, g, to) => { saved.push(...rows.map((r) => [r.row, r.fields.availability])); gone.push(...g); io.to = to; } };
  await follow({ known, readTo: 7 }, io, () => {});
  assert.deepEqual(saved.sort((a, b) => a[0] - b[0]), [[2, "Reserved"], [3, "Sold"], [8, "Available"]]); assert.deepEqual(gone, [5]); assert.equal(io.to, 8);
  await assert.rejects(follow({ known, readTo: 7 }, { ...io, reread: async () => [] }, () => {}), /nothing was changed/);
});
