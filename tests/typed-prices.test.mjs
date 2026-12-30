import assert from "node:assert/strict";
import { test } from "node:test";
import { typedPrices } from "../src/lib/typed-prices.ts";

const read = (s) => typedPrices(s);
test("reads the ways agents write a price", () => {
  assert.deepEqual(read("690k 720k 750k"), { prices: [690000, 720000, 750000], unclear: [] });
  assert.deepEqual(read("RM 690,000, rm720,000; 1.2m / 1.05 juta"), { prices: [690000, 720000, 1200000, 1050000], unclear: [] });
  assert.deepEqual(read("690, 720 and 1.2"), { prices: [690000, 720000, 1200000], unclear: [] });
  assert.deepEqual(read("690k,720k\n750000"), { prices: [690000, 720000, 750000], unclear: [] });
  assert.deepEqual(read("RM798,888.00 850 ribu"), { prices: [798888, 850000], unclear: [] });
});
test("counts a repeated price once", () => assert.deepEqual(read("690k 690,000").prices, [690000]));
test("never guesses at what is not a price", () => {
  assert.deepEqual(read("").prices, []);
  assert.deepEqual(read("690,720,750").prices, []); assert.ok(read("690,720,750").unclear.length);
  for (const s of ["murah", "1540sqft", "3+1 bilik", "999m"]) { const r = read(s); assert.ok(r.unclear.length, s); assert.deepEqual(r.prices, [], s); }
});
