import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { planSearch, readHits } from "../src/lib/telegram-live.ts";

// Every advertisement here is invented
const channel = { id: 111, title: "KL Listings", username: "kl_listings", group: false, linkable: true };
const closed = { id: 222, title: "Closed Group", group: true, linkable: true }, small = { id: 333, title: "Small Group", group: true, linkable: false };
let n = 0;
const post = (text, chat = channel, date = 1000 + n) => ({ id: ++n, date, text, chat });
const find = (q, ...m) => readHits(m, planSearch(q));

test("live search: a buyer's words become place searches, with the filler left out", () => {
  const p = planSearch("lead cari rumah di Setiawangsa, bajet bawah 1 juta");
  assert.deepEqual(p.queries, ["setiawangsa", "setia wangsa"]);
  assert.equal(p.intent.filters.price_max, 1000000);
  assert.deepEqual(planSearch("Shah Alam atau Setia Alam bawah 650k").queries, ["shah alam", "s alam", "setia alam"]);
  assert.deepEqual(planSearch("bawah 500k").queries, []);
  assert.deepEqual(planSearch("Shah Alam atau Setia Alam bawah 650k").intent.understood, ["Shah Alam", "Setia Alam", "For Sale", "Up to RM650,000"]);
});

test("live search: only what fits the budget and is still open", () => {
  const r = find("Setiawangsa bawah 1 juta",
    post("FOR SALE\nCondo Seri Contoh, Setiawangsa\nRM 620,000\n3 bilik 2 bilik air\n1,100 sqft"),
    post("FOR SALE\nDouble storey terrace Setiawangsa\nRM 1,450,000\n4 bilik"),
    post("**BOOKED**\nFOR SALE\nApartment Contoh, Setiawangsa\nRM 400,000\n3 bilik"),
    post("FOR RENT\nCondo Seri Contoh, Setiawangsa\nRM 2,000 sebulan\n3 bilik"),
    post("WTB condo Setiawangsa budget 700k, buyer ready"),
    post("Selamat pagi semua, jom sarapan di Setiawangsa"));
  assert.deepEqual(r.good.map((h) => h.price), [620000]);
  assert.equal(r.gone, 1);
  assert.equal(r.other, 4);
  assert.equal(r.good[0].url, "https://t.me/kl_listings/1");
});

test("live search: links for closed groups, none for small ones", () => {
  const ad = (p) => `FOR SALE\nCondo Contoh ${p}, Setiawangsa\nRM ${p}00,000\n3 bilik`;
  const r = find("Setiawangsa bawah 1 juta", post(ad(5), closed), post(ad(6), small));
  assert.deepEqual(r.good.map((h) => h.url).sort(), [`https://t.me/c/222/${n - 1}`, null]);
});

test("live search: the same advertisement is shown once, the newest first", () => {
  const ad = "FOR SALE\nCondo Seri Contoh, Setiawangsa\nRM 620,000\n3 bilik";
  const old = post(ad, closed, 5000), fresh = post(ad, channel, 9000), r = find("Setiawangsa bawah 1 juta", old, fresh, fresh);
  assert.equal(r.good.length, 1);
  assert.equal(r.good[0].copies, 1);
  assert.equal(r.good[0].channel, "KL Listings");
});

test("live search: missing facts and nearby places are pointed out, not hidden", () => {
  const r = find("Setiawangsa condo bawah 1 juta", post("FOR SALE\nCondo Contoh, Setiawangsa\n3 bilik 2 bilik air\nPM untuk harga"), post("FOR SALE\nCondo Contoh, Wangsa Maju\nRM 500,000\n3 bilik\nBerdekatan Setiawangsa"));
  assert.equal(r.good.length, 0);
  assert.equal(r.check.length, 2);
  assert.ok(r.check.some((h) => h.missing[0] === "Price not stated"));
  assert.match(r.check[1].missing[0], /in Wangsa Maju.*only mentioned/);
});

test("live search: the served crypto file matches the installed library", () => {
  assert.ok(readFileSync("public/mtcute.wasm").equals(readFileSync("node_modules/@mtcute/wasm/mtcute.wasm")));
});

test("live search: a landed search leaves out units in a block, and praise is not a name", () => {
  const r = find("setiawangsa bawah 1 juta landed",
    post("FOR SALE KELUMPUK CONTOH, TAMAN KERAMAT AU3, KUALA LUMPUR\nRM190,000\n547 sqft\n2 bilik 1 bilik air\nDekat Setiawangsa"),
    post("CONDO / APARTMENT, Sri Contoh Apartment\nRM290,000\n3 bilik\nnear Setiawangsa"),
    post("PALING MURAH GUYS\n\nDouble Storey Terrace\nTaman Contoh, Ampang\nRM599,000\n3 bilik 3 bilik air\nBerdekatan Setiawangsa"),
    post("Double Storey Terrace\nJalan Contoh, Setiawangsa\nRM980,000\n4 bilik"));
  assert.deepEqual(r.good.map((h) => h.price), [980000]);
  assert.deepEqual(r.check.map((h) => h.price), [599000]);
  assert.doesNotMatch(r.check[0].title, /MURAH/);
  assert.match(r.check[0].missing[0], /in Ampang/);
});

test("live search: near a place is not in it, even when no other area is given", () => {
  const r = find("Setiawangsa bawah 1 juta", post("Condo Sri Contoh\nRM290,000\n3 bilik\nnear Setiawangsa"));
  assert.equal(r.good.length, 0);
  assert.match(r.check[0].missing[0], /only mentioned/);
});

test("live search: a name of two words is found as one name, never as loose words", () => {
  const p = planSearch("Sri contoh");
  assert.deepEqual(p.queries, ["sri contoh", "seri contoh", "sricontoh"]);
  assert.deepEqual([p.intent.terms, p.intent.understood], [[], ["Sri Contoh"]]);
  const ad = (name, price, more = "") => post(`FOR SALE\n${name}\nRM ${price},000\n775 sqft\n3 bilik 2 bilik air\nFreehold${more}`);
  const ads = [ad("Apartment Sri Contoh, Bukit Jalil", 300), ad("Apartment Seri Contoh, Bukit Jalil", 301), ad("Pangsapuri #SriContoh Bukit Jalil", 302),
    ad("Apartment Sri Lain Seksyen 27 Shah Alam", 320, "\nLoan Bank Contoh boleh"), ad("Apartment Sri Rembia, Kajang", 321, "\n5 min to Sri Contoh"), ad("Condo Lain, Bukit Jalil", 322, "\nNear Sri Contoh")];
  const r = find("Sri contoh", ...ads);
  assert.deepEqual(r.good.map((h) => h.price).sort(), [300000, 301000, 302000]);
  assert.equal(r.check.length, 0);
  assert.deepEqual(find("sri contoh bukit jalil bawah 301k", ...ads).good.map((h) => h.price).sort(), [300000, 301000]);
  assert.deepEqual(find("Apartment sri contoh", ...ads).good.length, 3);
});

test("live search: in a post with several homes, only the one with the name", () => {
  const r = find("sri contoh", post("FOR SALE\n\n1. Apartment Sri Contoh, Cheras\nRM 300,000\n3 bilik 800 sqft\n\n2. Apartment Sri Lain, Cheras\nRM 310,000\n3 bilik 820 sqft"));
  assert.deepEqual([...r.good, ...r.check].map((h) => h.price), [300000]);
});

test("live search: names keep their optional Taman, stand next to a place, and leave describing words loose", () => {
  assert.deepEqual(planSearch("taman sri contoh").queries.slice(0, 2), ["taman sri contoh", "taman seri contoh"]);
  assert.ok(planSearch("taman sri contoh").names[0].includes("sri contoh"));
  assert.deepEqual(planSearch("sri contoh mrt").intent.terms.map((t) => t[0]), ["lrt"]);
  const near = planSearch("contoh heights puchong");
  assert.deepEqual([near.queries, near.places], [["contoh heights", "contohheights"], [["puchong"]]]);
  assert.deepEqual(planSearch("shah alam seksyen 27").queries, ["seksyen 27", "section 27", "seksen 27", "sek 27", "seksyen27"]);
  assert.equal(planSearch("sri contoh atau sri lain").names.length, 1);
  assert.deepEqual(planSearch("setiawangsa mrt").queries, ["setiawangsa", "setia wangsa"]);
});
