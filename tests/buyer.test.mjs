import assert from "node:assert/strict";
import { test } from "node:test";
import { leadFields, parseBuyer, scoreListing } from "../src/lib/buyer.ts";

const show = (t) => Object.fromEntries(parseBuyer(t).criteria.reqs.map((r) => [r.key, [r.level, r.key === "location" ? r.value.map((g) => g[0]).join("|") : Array.isArray(r.value) ? r.value.join("|") : r.value]]));
const TERRACE = "Terrace House|Single Storey Terrace|Double Storey Terrace|Triple Storey Terrace";
const WTB = "WTB URGENT\n\nArea Shah Alam / Setia Alam / Klang\nDouble Storey Terrace\nBudget max RM650k\nFreehold only\nNon Bumi\nMin 4 bedrooms\nPrefer renovated\nLoan ready\nNak masuk dalam 3 bulan\nAhmad 012-345 6789";

test("the example buyer message", () => {
  assert.deepEqual(show(WTB), { location: ["must", "shah alam|setia alam|klang"], price_max: ["must", 650000], category: ["must", TERRACE], storeys: ["must", 2], bedrooms: ["must", 4],
    tenure: ["must", "Freehold"], bumi_status: ["must", "Non-Bumi Lot"], renovation: ["prefer", "Renovated|Partially Renovated"] });
  const b = parseBuyer(WTB);
  assert.deepEqual([b.phone, b.timeline, b.criteria.txn, b.criteria.flex, b.criteria.states], ["012-345 6789", "1-3 Months", "For Sale", 0, ["Selangor"]]);
  assert.deepEqual(leadFields(b.criteria, ["Terrace House"]), { preferred_location: "Shah Alam, Setia Alam, Klang", preferred_property_type: "Terrace House", budget_min: null, budget_max: 650000, preferred_bedrooms: 4, preferred_bathrooms: null });
});
test("one-line requests in English and Malay", () => {
  assert.deepEqual(show("Double storey Shah Alam bawah 600k freehold"), { location: ["must", "shah alam"], price_max: ["must", 600000], storeys: ["must", 2], tenure: ["must", "Freehold"] });
  assert.deepEqual(show("Condo area Subang Jaya minimum 3 bilik walking distance LRT"), { location: ["must", "subang jaya"], category: ["must", "Condominium"], bedrooms: ["must", 3], lrt: ["prefer", "lrt"] });
  const k = show("Rumah landed Klang non bumi below RM500k");
  assert.deepEqual([k.location[1], k.price_max[1], k.bumi_status[1], k.category[1].split("|").length], ["klang", 500000, "Non-Bumi Lot", 7]);
  assert.deepEqual(show("Corner lot Bangi 4 bilik fully renovated"), { location: ["must", "bangi"], bedrooms: ["must", 4], renovation: ["must", "Renovated|Partially Renovated"], lot_position: ["must", "Corner Lot"] });
  assert.deepEqual(show("Rumah dekat Setia Alam budget 700k taknak leasehold"), { location: ["must", "setia alam"], price_max: ["must", 700000], tenure: ["must", "Freehold"] });
  assert.deepEqual(show("nak sewa condo wangsa maju max rm1800, kalau boleh fully furnished"), { location: ["must", "wangsa maju"], price_max: ["must", 1800], category: ["must", "Condominium"], furnishing: ["prefer", "Fully Furnished"] });
  assert.equal(parseBuyer("nak sewa condo wangsa maju max rm1800").criteria.txn, "For Rent");
  assert.deepEqual(show("Lokasi: Taman Sri Muda, Kota Kemuning\nnot more than 600k\ntaknak flat").location, ["must", "taman sri muda|kota kemuning"]);
  assert.deepEqual(show("Lokasi: Taman Sri Muda\nnot more than 600k\ntaknak flat").exclude, ["must", "flat"]);
  assert.deepEqual(show("hello"), {});
});

const base = { code: "ML-1", title: "DST Setia Alam", project_name: null, full_address: null, street: null, area: "Setia Alam", district: null, city: null, state: "Selangor", postcode: null, category: "Double Storey Terrace", subtype: null, facing: null, agent_name: null, agency_name: null, source_channel: null,
  description: "", storeys: 2, bedrooms: 4, bathrooms: 3, parking: null, tenure: "Freehold", bumi_status: "Non-Bumi Lot", title_type: null, furnishing: null, renovation: "Renovated", lot_position: null, built_up_sqft: 1800, land_sqft: 1400, asking_price: 620000, rental_price: null, property_id: null, availability: "Available", verified_at: "2026-12-20", group: "pass", miss: [], unknown: [] };
const c = parseBuyer(WTB).criteria;
const score = (x, crit = c) => scoreListing({ ...base, ...x }, crit);
test("scores, groups and reasons", () => {
  const s = score({});
  assert.deepEqual([s.score, s.group], [100, "excellent"]);
  assert.ok(s.lines.every((l) => l.state === "yes") && s.lines.some((l) => l.text === "Below budget by RM 30,000"));
  assert.deepEqual([score({ renovation: null }).score, score({ renovation: "Original" }).group], [94, "excellent"]);
  assert.ok(score({ availability: "Unverified" }).lines.some((l) => l.text === "Availability needs confirmation"));
});
test("a broken or unstated must is never a match", () => {
  for (const x of [{ asking_price: 650001 }, { tenure: "Leasehold" }, { bumi_status: "Bumi Lot" }, { bedrooms: 3 }, { area: "Puchong", title: "DST" }, { storeys: 1 }]) assert.equal(score(x).group, "alternative", JSON.stringify(x));
  assert.deepEqual(score({ tenure: "Leasehold" }).relaxed, ["Tenure"]);
  for (const x of [{ tenure: null }, { asking_price: null }, { bedrooms: null }, { area: null, title: "DST" }]) assert.equal(score(x).group, "verify", JSON.stringify(x));
});
test("budget flexibility only when switched on, and it costs score", () => {
  const over = score({ asking_price: 670000 }, { ...c, flex: 5 });
  assert.equal(over.group, "good");
  assert.ok(over.lines.some((l) => l.text === "Over budget by RM 20,000"));
});
test("weights are scaled to what was asked", () => {
  assert.equal(score({ tenure: null }, { txn: "For Sale", flex: 0, reqs: [{ key: "location", level: "must", value: [["setia alam"]] }, { key: "tenure", level: "prefer", value: ["Freehold"] }] }).score, 75);
});

test("a price below market is read, and compared only when it is known", () => {
  assert.deepEqual(show("Nak BMV 20%, Shah Alam, bawah 600k"), { location: ["must", "shah alam"], price_max: ["must", 600000], bmv: ["must", 20] });
  assert.deepEqual(show("WTB Klang\nat least 15% below market value").bmv, ["must", 15]);
  assert.deepEqual(show("WTB Klang below market").bmv, ["prefer", 15]);
  assert.equal(show("WTB Klang below 500k").bmv, undefined);
  const want = { txn: "For Sale", flex: 0, reqs: [{ key: "bmv", level: "must", value: 20 }] };
  assert.equal(score({ bmv: 24.6 }, want).group === "excellent" || score({ bmv: 24.6 }, want).score === 100, true);
  assert.equal(score({ bmv: 12 }, want).relaxed.length, 1);
  assert.equal(score({}, want).group, "verify");
  assert.ok(score({ bmv: -8 }, want).lines.some((x) => x.text === "Price 8% above completed sales"));
});
