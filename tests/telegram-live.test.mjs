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
  assert.ok(r.check.some((h) => /nearby/.test(h.missing[0])));
});

test("live search: the served crypto file matches the installed library", () => {
  assert.ok(readFileSync("public/mtcute.wasm").equals(readFileSync("node_modules/@mtcute/wasm/mtcute.wasm")));
});
