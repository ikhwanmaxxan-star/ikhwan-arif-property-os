import assert from "node:assert/strict";
import { test } from "node:test";
import { adChecklist, adProblems, DEFAULT_TEMPLATES, fillTemplate, PLACEHOLDERS, secretsOf, unknownPlaceholders } from "../src/lib/ads.ts";

const me = { full_name: "Ikhwan Arif", ren_number: "REN 35921", agency_name: "Esprit Estate Agency", phone: "011-2345 6789" };
const l = { code: "ML-0001", title: "Condo Contoh by Aminah 012-345 6780 t.me/contoh/1", project_name: "Contoh", area: "Kajang", city: "Kajang", state: "Selangor", category: "Condominium", transaction_type: "For Sale",
  asking_price: 450000, rental_price: null, built_up_sqft: 1050, land_sqft: null, land_dimensions: null, bedrooms: 3, bathrooms: 0, parking: null, furnishing: "Fully Furnished", renovation: null, tenure: "Freehold",
  lot_position: null, maintenance_fee: null, description: "Call Aminah 012-345 6780", property_id: null, archived: false, availability: "Available", verified_at: new Date().toISOString(), ad_permission: "Allowed", photo_permission: "Allowed" };
const secrets = secretsOf({ names: ["Aminah", "Contoh Realty", null], phones: ["+60123456780"], refs: ["REN 12345"] }, me);
const ready = (x) => adChecklist({ ...l, ...x }).every((c) => c.ok);

test("every default template carries the user's identity and nothing of the agent's", () => {
  for (const [p, body] of Object.entries(DEFAULT_TEMPLATES)) {
    assert.deepEqual(unknownPlaceholders(body), [], p);
    const t = fillTemplate(body, l, me, secrets);
    for (const x of ["Ikhwan Arif", "REN 35921", "Esprit Estate Agency", "RM 450,000", "Kajang, Selangor", "ML-0001", "1,050 sqft"]) assert.ok(t.includes(x), `${p}: ${x}`);
    assert.doesNotMatch(t, /Aminah|345 6780|t\.me|[{}]|undefined|null/, p);
    assert.deepEqual(adProblems(t, me, secrets), { block: [], warn: [] }, p);
  }
  assert.match(fillTemplate(DEFAULT_TEMPLATES.WhatsApp, l, me, secrets), /^\*Condo Contoh by\*\nUntuk Dijual[\s\S]*Berperabot penuh[\s\S]*https:\/\/wa\.me\/601123456789/);
});
test("unknown facts drop their line; a studio's zero is kept", () => {
  assert.equal(fillTemplate("A\nLand: {land}\n\n\nBaths: {bathrooms}\n{phone}", l, { ...me, phone: null }, secrets), "A\n\nBaths: 0");
  assert.equal(fillTemplate("{price_ms}", { ...l, transaction_type: "For Sale / Rent", rental_price: 1800 }, me, secrets), "RM 450,000 / RM 1,800 sebulan");
  assert.equal(fillTemplate("{description}", { ...l, property_id: "x", description: "Nice {title} $&" }, me, secrets), "Nice {title} $&");
});
test("someone else's contact is caught in edited text", () => {
  const p = (t) => adProblems(`REN 35921 Esprit Estate Agency ${t}`, me, secrets);
  assert.equal(p("call 012 345 6780").block.length, 1);
  assert.equal(p("call 60123456780").block.length, 1);
  assert.equal(p("REN 12345, https://t.me/x/1").block.length, 2);
  assert.equal(p("call Aminah").warn.length, 1);
  assert.deepEqual(p("call +6011-2345 6789, RM 1,050,000, 0.5 acre, 2,000 1050 sqft, siap 2024"), { block: [], warn: [] });
  assert.equal(adProblems("hello", me, secrets).warn.length, 2);
});
test("ready only with a confirmed unit, both permissions, a price and a place", () => {
  assert.ok(ready({}));
  for (const x of [{ availability: "Reserved" }, { verified_at: null }, { verified_at: new Date(Date.now() - 15 * 864e5).toISOString() }, { ad_permission: "Pending Approval" }, { photo_permission: "Unknown" }, { asking_price: null }, { area: null, city: null }, { archived: true }, { transaction_type: "For Rent" }]) assert.ok(!ready(x), JSON.stringify(x));
  assert.ok(!adChecklist(l, true).every((c) => c.ok), "expired listing");
  assert.ok(ready({ property_id: "x", verified_at: null, photo_permission: "Unknown" }));
});
test("unknown fields in a template are reported", () => {
  assert.deepEqual(unknownPlaceholders("{title} {harga} {harga}"), ["harga"]);
  assert.equal(new Set(PLACEHOLDERS.map(([k]) => k)).size, PLACEHOLDERS.length);
});
