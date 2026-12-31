import assert from "node:assert/strict";
import { test } from "node:test";
import { adTypes, pricePlan, soldTypes, webQuestion, WEB_SEARCHES } from "../src/lib/price-check.ts";

const row = (category, price, dated = "2026-07-01") => ({ category, storeys: null, price, dated, state: "Selangor" });
test("a named place is looked up by its name, with its other spellings", () => {
  const p = pricePlan("bandar tasik kesuma teres bawah 400k");
  assert.match(p.or, /scheme\.ilike\."\*bandar tasik kesuma\*"/); assert.match(p.or, /bdr tasik kesuma/); assert.ok(!p.or.includes("area."));
  assert.ok(!/RM|400/.test(p.label), p.label);
  assert.equal(pricePlan("rawang bmv 20%").label, "Rawang");
  assert.ok(p.wanted("Single storey terrace") && p.wanted("Double storey terrace") && !p.wanted("High-rise") && !p.wanted(null));
});
test("an area is looked up in both the scheme and the area; short nicknames are not used", () => {
  const p = pricePlan("shah alam double storey"); assert.match(p.or, /area\.ilike\."\*shah alam\*"/); assert.ok(!p.or.includes('"*sa*"'));
  assert.ok(p.wanted("Double storey terrace") && !p.wanted("Single storey terrace") && !p.wanted("Triple storey terrace"));
});
test("no place, a listing code or a rental gives no price check", () => { for (const q of ["", "teres bawah 400k", "condo for rent bangsar", "ML-0001", "012-3456789", "taman"]) assert.equal(pricePlan(q), null, q); });
test("typed punctuation cannot change the database filter", () => { const p = pricePlan('kesuma",price.gt.0,(x)*%\\'); for (const part of p.or.split(",")) assert.match(part, /^(scheme|area)\.ilike\."\*[a-z0-9 ]+\*"$/); });
test("types are kept apart and the middle price is used", () => {
  const s = soldTypes([row("Single Storey Terrace", 300000), row("Single Storey Terrace", 310000, "2026-08-01"), row("Single Storey Terrace", 900000), row("Double Storey Terrace", 500000), row("Condominium", 100000)], pricePlan("kesuma teres").wanted);
  assert.deepEqual(s.types.map((t) => [t.type, t.n, t.mid, t.latest]), [["Single storey terrace", 3, 310000, "2026-08-01"], ["Double storey terrace", 1, 500000, "2026-07-01"]]);
  const q = webQuestion("Bandar Tasik Kesuma teres", s); assert.match(q, /Selangor.*Single storey terrace RM.310,000/); assert.ok(!q.includes("Double")); // one sale is not a middle price
  for (const w of WEB_SEARCHES) assert.equal(new URL(w.href(q)).searchParams.get("q"), q);
});
test("rentals, auctions and ads without a price are left out", () => {
  const h = (price, more = {}) => ({ price, rent: false, kind: "Subsale", ask: { category: "Condominium", storeys: null }, ...more });
  assert.deepEqual(adTypes([h(300000), h(320000), h(2000, { rent: true }), h(100000, { kind: "Auction" }), h(null), h(1, { ask: null })]).get("High-rise"), { n: 2, low: 305000, mid: 310000, high: 315000 });
});
