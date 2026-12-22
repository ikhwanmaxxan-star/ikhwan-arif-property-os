import assert from "node:assert/strict";
import { test } from "node:test";
import { guessMapping } from "../src/lib/import.ts";
import { MARKET_FIELDS, mapUnits, marketRows, marketType, needsUnit, readMonth } from "../src/lib/market.ts";
import { flip, FLIP_DEFAULTS, gainsTax, legalFee, readCosts, transferDuty } from "../src/lib/flip.ts";

const headers = ["Property Type", "District", "Mukim", "Scheme Name/Area", "Road Name", "Month, Year of Transaction Date", "Tenure", "Land/Parcel Area", "Unit", "Main Floor Area", "Unit", "Unit Level", "Transaction Price"];
const sheet = (rows, h = headers) => ({ name: "s", headers: h, rows });
const map = (h = headers) => mapUnits(h, guessMapping(h, MARKET_FIELDS));
const nap = { source: "Transaction", source_name: "NAPIC" };

test("a transaction file with unit columns maps itself", () => {
  assert.deepEqual(map(), ["category", "district", "mukim", "scheme", "road", "dated", "tenure", "land", "land_unit", "floor", "floor_unit", "level", "price"]);
  const s = sheet([["2 - 2 1/2 Storey Terraced", "Petaling", "Bandar Shah Alam", "SEKSYEN 7 SHAH ALAM", "JALAN 1", "January 2026", "Leasehold", 130, "sq.m", 150, "sq.m", "", "RM 620,000"]]);
  assert.equal(needsUnit(s, map()), false);
  const { data } = marketRows(s, map(), nap)[0];
  assert.equal(data.category, "Double Storey Terrace"); assert.equal(data.state, "Selangor"); assert.equal(data.area, "Shah Alam"); assert.equal(data.dated, "2026-01-01");
  assert.equal(data.price, 620000); assert.equal(Math.round(data.land_sqft), 1399); assert.equal(data.tenure, "Leasehold");
});
test("sizes without a unit are never guessed", () => {
  const h = ["Property Type", "State", "Project", "Land Area", "Price", "Date"], s = sheet([["Single Storey Terrace", "Selangor", "Taman Ujian", 1300, 400000, "2026-03-02"]], h);
  assert.equal(needsUnit(s, map(h)), true);
  assert.equal(marketRows(s, map(h), nap)[0].data.land_sqft, null);
  assert.equal(marketRows(s, map(h), { ...nap, unit: "sqft" })[0].data.land_sqft, 1300);
});
test("strata parcel area is the unit's built-up size", () => {
  const { data } = marketRows(sheet([["Condominium/Apartment", "Kuala Lumpur", "", "RESIDENSI UJIAN", "", "3/2026", "Freehold", 90, "m²", "", "", "12", 500000]]), map(), nap)[0];
  assert.equal(data.land_sqft, null); assert.equal(Math.round(data.built_up_sqft), 969); assert.equal(data.dated, "2026-03-01");
});
test("rows that cannot be used say why", () => {
  const r = (o) => marketRows(sheet([Object.assign(["Terraced 2 storey", "Petaling", "", "X", "", "2026-01", "", "", "", "", "", "", 500000], o)]), map(), nap)[0].error;
  assert.match(r({ 0: "Cluster House" }), /Type not compared/); assert.match(r({ 12: "" }), /price/); assert.match(r({ 5: "soon" }), /Date not understood/); assert.match(r({ 1: "Johor Bahru" }), /State not known/); assert.match(r({ 5: "2099-01" }), /range/);
  assert.equal(r({}), undefined);
});
test("identical sales are kept apart, and the same file gives the same keys", () => {
  const row = ["Flat", "Klang", "", "FLAT UJIAN", "", "2026-01", "", 60, "sq.m", "", "", "2", 200000], a = marketRows(sheet([row, row]), map(), nap), b = marketRows(sheet([row, row]), map(), nap);
  assert.notEqual(a[0].data.source_key, a[1].data.source_key); assert.deepEqual(a, b);
});
test("the mukim names the area, except where it is far wider", () => {
  const area = (mukim) => marketRows(sheet([["Flat", "Petaling", mukim, "FLAT UJIAN", "", "2026-01", "", 60, "sq.m", "", "", "2", 200000]]), map(), nap)[0].data.area;
  assert.equal(area("Kajang"), "Kajang"); assert.equal(area("Damansara"), null);
});
test("types and dates", () => {
  assert.equal(marketType("1 - 1 1/2 Storey Semi-Detached").category, "Semi-Detached"); assert.equal(marketType("Detached").category, "Bungalow"); assert.equal(marketType("Vacant Industrial Plot").category, "Industrial Land");
  assert.equal(marketType("2 - 2 1/2 Storey Shop").category, "Shoplot"); assert.equal(marketType("Terraced Factory").category, "Factory"); assert.equal(marketType("Terraced"), null); assert.equal(marketType("Town House").category, "Townhouse");
  assert.equal(readMonth("Ogos 2025"), "2025-08-01"); assert.equal(readMonth("Mac 2025"), "2025-03-01"); assert.equal(readMonth("Jan-26"), "2026-01-01"); assert.equal(readMonth("5/2/2026"), "2026-02-05"); assert.equal(readMonth("13/2026"), null);
});
test("duty, fees and tax", () => {
  assert.equal(transferDuty(500000), 9000); assert.equal(transferDuty(1200000), 32000); assert.equal(legalFee(600000), 7250); assert.equal(legalFee(20000), 500); assert.equal(legalFee(0), 0);
  assert.equal(gainsTax(50000, 12), 12000); assert.equal(gainsTax(200000, 12), 54000); assert.equal(gainsTax(-1, 12), 0); assert.equal(gainsTax(200000, 61), 0);
});
test("flip adds up", () => {
  const f = flip(500000, 700000, FLIP_DEFAULTS), sum = f.lines.reduce((n, [, v]) => n + v, 0);
  assert.equal(f.costs, sum); assert.equal(f.profit, 200000 - sum); assert.ok(f.profit > 0 && f.profit < 100000);
  assert.ok(flip(500000, 500000, FLIP_DEFAULTS).profit < 0);
  assert.equal(readCosts({ renovation: -5, months: 6 }).renovation, FLIP_DEFAULTS.renovation); assert.equal(readCosts({ months: 6 }).months, 6);
});
