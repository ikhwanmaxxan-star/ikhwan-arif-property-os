import assert from "node:assert/strict";
import { test } from "node:test";
import { readHits } from "../src/lib/telegram-live.ts";
import { comparable, gradeFound, othersAsk, planRadar } from "../src/lib/telegram-radar.ts";

// Every advertisement here is invented
const band = { min: 15, most: 70, max: 1_450_000 }, chat = { id: 1, title: "KL Listings", username: "kl", group: false, linkable: true };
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
test("radar: everything from 15% to 70% is graded, deepest first; the rest is counted", () => {
  const h = (key) => ({ key }), e = (discount, confidence = "High") => ({ value: 100, n: 5, scope: "Project", discount, confidence, reason: null });
  const at = { a: 15, b: 19.9, c: 20, d: 29, e: 30, f: 45, g: 50, h: 70, i: 14.9, j: 71 };
  const r = gradeFound([...Object.keys(at), "none"].map(h), new Map([...Object.entries(at).map(([k, d]) => [k, e(d, k === "d" ? "Low" : "High")]), ["none", { ...e(null), value: null }]]), band);
  assert.deepEqual(r.grades.map((g) => [g.label, g.hits.map((x) => x.key).join("")]), [["50% to 70%", "hg"], ["40% to 50%", "f"], ["30% to 40%", "e"], ["20% to 30%", "dc"], ["15% to 20%", "ba"]]);
  assert.deepEqual([r.total, r.compared, r.beyond], [8, 10, 1]);
  assert.deepEqual(gradeFound(["p", "q", "r"].map(h), new Map([["p", { value: null, reason: "Size" }], ["q", { value: null, reason: "Type" }], ["r", { value: null, reason: "Records" }]]), band).not, { type: 1, size: 1, sales: 1 });
});
test("radar: other ads are averaged only within the same area, type and size", () => {
  const h = (key, price, o = {}) => ({ key, ask: { title: key, project_name: null, area: "Shah Alam", city: null, state: "Selangor", category: "Double Storey Terrace", storeys: 2, tenure: "Freehold", built_up_sqft: 1600, land_sqft: 1400, asking_price: price, ...o } });
  const list = [h("a", 400000), h("b", 600000), h("c", 620000), h("d", 640000), h("far", 100000, { area: "Klang" }), h("big", 100000, { land_sqft: 4000 }), h("flat", 100000, { category: "Apartment", land_sqft: null })];
  const r = othersAsk(list);
  assert.deepEqual(r.get("a"), { value: 620000, n: 3 });
  assert.deepEqual([...r.keys()], ["a", "b", "c", "d"]);
});
test("radar: other ads for a condo are matched by project, read from the title when it is not labelled", () => {
  const h = (key, title, price, o = {}) => ({ key, ask: { title, project_name: null, area: "Puchong", city: null, state: "Selangor", category: "Condominium", storeys: null, tenure: null, built_up_sqft: 850, land_sqft: null, asking_price: price, ...o } });
  const r = othersAsk([h("a", "Contoh Heights Condo, Puchong", 250000), h("b", "FOR SALE Contoh Heights", 340000), h("c", "Contoh Heights Puchong", 350000, { project_name: "Contoh Heights" }), h("d", "Contoh Heights condominium freehold", 360000),
    ...["Condominium Puchong", "CONDO UNTUK DIJUAL", "Condo for sale", "Freehold condo 850 sqft"].map((t, i) => h(`x${i}`, t, 100000))]);
  assert.deepEqual([...r.keys()], ["a", "b", "c", "d"]);
  assert.deepEqual(r.get("a"), { value: 350000, n: 3 });
});
