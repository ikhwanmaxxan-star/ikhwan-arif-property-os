import assert from "node:assert/strict";
import { test } from "node:test";
import { shortName } from "../src/lib/short-name.ts";

test("a listing is named by its condo or housing area and the place", () => {
  for (const [title, area, want] of [
    ["APARTMENT Desa Tun Razak Cheras KL", "Cheras", "Desa Tun Razak, Cheras"],
    ["SRI IMPIAN CONDO BRICKFIELDS KL", "Brickfields", "Sri Impian, Brickfields"],
    ["Apartment Sri Gotong Batu Caves", "Batu Caves", "Sri Gotong, Batu Caves"],
    ["Berlian Residence, Setapak Kuala Lumpur", "Setapak", "Berlian Residence, Setapak"],
    ["CORNER LOT Double Storey Bungalow Jalan Tarun, Subang Alam, Seksyen 27 Shah Alam", "Shah Alam", "Subang Alam, Shah Alam"],
    ["2 STOREY TERRACE Taman Koperasi Polis Fasa 2, Batu Caves, Gombak", "Batu Caves", "Taman Koperasi Polis Fasa 2, Batu Caves"],
    ["2 Storey Terrace House, Taman Medan, Petaling Jaya", "Petaling Jaya", "Taman Medan, Petaling Jaya"],
    ["Le Jardine Condominium Pandan Indah Ampang KL", "Pandan Indah", "Le Jardine, Pandan Indah"],
  ]) assert.equal(shortName({ title, area }), want, title);
});
test("a heading without a name takes it from the post, or says what and where", () => {
  const l = { title: "EACH FLOOR 4 UNIT ONLY (SUPER PRIVACY)", area: "Cheras", category: "Condominium" };
  assert.equal(shortName(l, "FOR SALE :\n⭐ EACH FLOOR 4 UNIT ONLY\nAsking Price RM 580,000\nDesa Green Condominium, Cheras\n"), "Desa Green, Cheras");
  assert.equal(shortName(l), "Condominium, Cheras");
  assert.equal(shortName({ title: "OWNER NOT RESPONSIVE", area: "Kelana Jaya", category: "Apartment" }, "OWNER NOT RESPONSIVE\nBOOKING 1K"), "Apartment, Kelana Jaya");
});
test("a name the rule does not know is kept, not replaced", () => {
  for (const title of ["Kembar Dua", "Twin Palms", "Factory Bayu", "Teres Radar murah"]) assert.equal(shortName({ title, area: "Setapak", category: "Condominium" }), title);
});
