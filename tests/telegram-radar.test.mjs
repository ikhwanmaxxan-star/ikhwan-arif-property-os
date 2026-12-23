import assert from "node:assert/strict";
import { test } from "node:test";
import { readHits } from "../src/lib/telegram-live.ts";
import { comparable, planRadar, sortFound } from "../src/lib/telegram-radar.ts";

// Every advertisement here is invented
const band = { min: 20, most: 30, max: 1_450_000 }, chat = { id: 1, title: "KL Listings", username: "kl", group: false, linkable: true };
let n = 0;
const post = (text) => ({ id: ++n, date: 1000 + n, text, chat });

test("radar: with no place it searches the words agents use, up to the highest price", () => {
  const p = planRadar("", band);
  assert.ok(p.queries.includes("for sale")); assert.equal(p.intent.filters.price_max, 1_450_000);
  assert.deepEqual(planRadar("Shah Alam bawah 500k", band).queries, ["shah alam", "s alam"]);
  assert.equal(planRadar("Shah Alam bawah 500k", band).intent.filters.price_max, 500_000);
  assert.throws(() => planRadar("sewa Shah Alam", band), /sale prices only/);
});
test("radar: only open sale ads with a price and a known state are compared", () => {
  const hits = comparable(readHits([
    post("FOR SALE\nDouble storey terrace Taman Contoh, Shah Alam\nRM 500,000\nLand 1,400 sqft\nFreehold"),
    post("FOR RENT\nCondo Contoh, Shah Alam\nRM 1,500 sebulan\n900 sqft"),
    post("**SOLD**\nFOR SALE\nDouble storey terrace Taman Lain, Shah Alam\nRM 510,000\nLand 1,400 sqft"),
    post("FOR SALE\nBungalow Contoh, Shah Alam\nRM 3,000,000\nLand 6,000 sqft"),
    post("Selamat pagi semua")], planRadar("", band)));
  assert.equal(hits.length, 1);
  assert.deepEqual([hits[0].ask.state, hits[0].ask.category, hits[0].ask.land_sqft, hits[0].ask.asking_price], ["Selangor", "Double Storey Terrace", 1400, 500000]);
});
test("radar: the band, weak estimates and very low prices are kept apart, deepest first", () => {
  const h = (key) => ({ key }), e = (discount, confidence = "High") => ({ value: 100, n: 5, scope: "Project", discount, confidence, reason: null });
  const r = sortFound(["a", "b", "c", "d", "e", "f"].map(h), new Map([["a", e(21)], ["b", e(29, "Medium")], ["c", e(25, "Low")], ["d", e(45)], ["e", e(10)], ["f", { ...e(null), value: null }]]), band);
  assert.deepEqual([r.fit.map((x) => x.key), r.check.map((x) => x.key), r.compared], [["b", "a"], ["d", "c"], 5]);
});
