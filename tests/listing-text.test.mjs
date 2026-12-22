import assert from "node:assert/strict";
import { test } from "node:test";
import { parseListing, parseSearch } from "../src/lib/listing-text.ts";

const TERRACES = ["Terrace House", "Single Storey Terrace", "Double Storey Terrace", "Triple Storey Terrace"];
const search = (q, filters, terms = [], places = []) => test(`search: ${q}`, () => {
  const r = parseSearch(q);
  assert.deepEqual(r.filters, filters);
  assert.deepEqual(r.terms.map((t) => t[0]), terms);
  assert.deepEqual(r.places.map((t) => t[0]), places);
});
const sale = (max) => ({ txn: "For Sale", price_max: max });

// The examples from the brief
search("Cheras bawah 500k", sale(500000), ["cheras"]);
search("Ampang landed freehold", { category: [...TERRACES, "Townhouse", "Semi-Detached", "Bungalow"], tenure: ["Freehold"] }, ["ampang"]);
search("Wangsa Maju condo 3 bilik", { category: ["Condominium"], bedrooms_min: 3, bedrooms_max: 3 }, ["wangsa maju"]);
search("Kajang rumah teres bawah 450k", { ...sale(450000), category: TERRACES }, ["kajang"]);
search("Shah Alam factory 10000 sqft", { size_min: 8500, size_max: 11500, category: ["Factory"] }, ["shah alam"]);
search("Semenyih corner lot", { lot_position: ["Corner Lot"] }, ["semenyih"]);
search("Puchong 2 storey renovated", { storeys_min: 2, storeys_max: 2.5, renovation: ["Renovated", "Partially Renovated"] }, ["puchong"]);
search("Keramat apartment murah", { category: ["Apartment"], sort: "price_asc" }, ["keramat"]);
search("Property boleh COA", { coa_status: ["COA Allowed"] });
search("Property boleh advertise", { ad_permission: ["Allowed"] });
search("Owner urgent sale", { txn: "For Sale", owner_direct: true }, ["urgent"]);
search("KL condo above 1000 sqft", { size_min: 1000, category: ["Condominium"] }, [], ["kuala lumpur"]);
search("Industrial Klang below 1.5 million", { ...sale(1500000), category: ["Factory", "Warehouse", "Industrial Property", "Industrial Land"] }, ["klang"]);
// Variations
search("condo pj 500k-700k", { txn: "For Sale", price_min: 500000, price_max: 700000, category: ["Condominium"] }, ["petaling jaya"]);
search("500-700k bangsar", { txn: "For Sale", price_min: 500000, price_max: 700000 }, ["bangsar"]);
search("sewa apartment setapak bawah 1500", { txn: "For Rent", price_max: 1500, category: ["Apartment"] }, ["setapak"]);
search("3r2b ff cheras 2k", { txn: "For Rent", price_max: 2000, bedrooms_min: 3, bedrooms_max: 3, bathrooms_min: 2, furnishing: ["Fully Furnished"] }, ["cheras"]);
search("semi-d bangi atas 1 juta non bumi", { txn: "For Sale", price_min: 1000000, category: ["Semi-Detached"], bumi_status: ["Non-Bumi Lot"] }, ["bangi"]);
search("SS2 double storey no coa", { storeys_min: 2, storeys_max: 2.5, coa_status: ["No COA"] }, ["ss2"]);
search("tanah pertanian 2 ekar n9", { land_sqft_min: 74052, land_sqft_max: 100188, category: ["Agricultural Land"] }, [], ["negeri sembilan"]);
search("bawah 500 kepong", sale(500000), ["kepong"]);
search("RM450,000 rawang", sale(450000), ["rawang"]);
search("seksyen 7 shah alam", {}, ["shah alam", "seksyen", "7"]);
search("", {});
test("search: own shorthand", () => {
  assert.deepEqual(parseSearch("RH bawah 600k", [{ alias: "rh", meaning: "Residensi Harmoni" }]).terms, [["residensi harmoni", "rh"]]);
});

const has = (name, text, fields, review = [], absent = []) => test(`listing: ${name}`, () => {
  const r = parseListing(text);
  for (const [k, v] of Object.entries(fields)) assert.equal(r.fields[k], v, `${k}: ${r.fields[k]}`);
  for (const w of review) assert.ok(r.review.some((x) => x.includes(w)), `expected review note "${w}" in ${JSON.stringify(r.review)}`);
  for (const k of absent) assert.equal(r.fields[k], undefined, `${k} should stay blank, got ${r.fields[k]}`);
});
has("mixed BM and shorthand", `🔥 FOR SALE 🔥
DS Terrace House Taman Contoh, Kajang
22x70, FH, Non Bumi
4R3B
BU 1,800 sqft
Harga: RM650K nego
Market value RM720k
COA welcome
Contact: Aminah 012-345 6789 REN 12345
https://t.me/contohchannel/123`,
{ title: "DS Terrace House Taman Contoh, Kajang", category: "Double Storey Terrace", storeys: "2", area: "Kajang", state: "Selangor", land_dimensions: "22 x 70", land_sqft: "1540",
  tenure: "Freehold", bumi_status: "Non-Bumi Lot", bedrooms: "4", bathrooms: "3", built_up_sqft: "1800", asking_price: "650000", advertised_market_value: "720000", negotiable: "Yes",
  coa_status: "COA Allowed", agent_name: "Aminah", agent_phone: "012-345 6789", agent_ren: "REN 12345", transaction_type: "For Sale", source_url: "https://t.me/contohchannel/123" },
["22 x 70"], ["ad_permission", "furnishing", "maintenance_fee", "rental_price"]);
has("condo for rent", `Residensi Contoh Condo Wangsa Maju
Rental RM1,800/month
3 bilik 2 bilik air
900 sqft, 2 carpark
Partially furnished
Maintenance fee: RM250
NO COA`,
{ category: "Condominium", rental_price: "1800", transaction_type: "For Rent", bedrooms: "3", bathrooms: "2", built_up_sqft: "900", parking: "2", furnishing: "Partially Furnished",
  maintenance_fee: "250", coa_status: "No COA", area: "Wangsa Maju", state: "Kuala Lumpur" }, [], ["asking_price", "tenure", "agent_phone"]);
has("price in millions", "Factory Shah Alam\nLA: 10,000 sqft\nBU: 6000sf\nRM1.2M\nLeasehold until 2089", { category: "Factory", asking_price: "1200000", land_sqft: "10000", built_up_sqft: "6000", tenure: "Leasehold", lease_expiry: "2089" });
has("several properties", "Listing Cheras\n1. Condo A RM400k\n2. Condo B RM500k", { asking_price: "400000", area: "Cheras" }, ["several properties", "More than one price", "State is not stated"], ["state"]);
has("nothing useful", "hello there", {}, ["No price", "Property type not found", "Area not found"], ["asking_price", "transaction_type", "area", "state", "coa_status"]);

test("BMV with a percentage is a filter; the word alone is searched for", () => {
  assert.equal(parseSearch("shah alam bmv 20%").filters.bmv_min, 20);
  assert.deepEqual([parseSearch("20% below market klang").filters.bmv_min, parseSearch("20% below market klang").filters.price_max], [20, undefined]);
  assert.equal(parseSearch("klang bmv").filters.bmv_min, undefined);
  assert.equal(parseSearch("klang below 500k").filters.price_max, 500000);
});

test("a channel advertisement: the name is the property, not the headline above it", () => {
  const ad = (top, name, rest = "") => `${top}\n\n${name}\n\n==========\nAsking Price : RM 420,000 NEGO\n==========\n\nPROPERTY DETAILS :\n=======\n- Freehold OPEN\n- 3 Bedrooms & 2 Bathrooms\n- Built up : 900 sqft\n${rest}\nAMENITIES :\n=======\n- Shoplots and office\n- KLCC 12 km\n- Aeon Wangsa Maju\n\nACCESSIBILITY\n- Easy access to Shah Alam\n\n==========\nAsking Price : RM 420,000 NEGO`;
  const f = parseListing(ad("BOOKED ❌❌❌\n\n⭐️CHEAPEST UNIT\n⭐️LOW FLEXIBLE DEPOSIT\n⭐️Walking distance to surau", "Pangsapuri Contoh Indah, Taman Contoh, Klang.")).fields;
  assert.deepEqual([f.title, f.area, f.state, f.category, f.availability, f.bumi_status, f.tenure], ["Pangsapuri Contoh Indah, Taman Contoh, Klang", "Klang", "Selangor", "Apartment", "Reserved", "Non-Bumi Lot", "Freehold"]);
  const g = parseListing(ad("FOR SALE :\n\n🔥 RENOVATED EXTENDED ✔️", "2 Storey House Taman Contoh Puchong")).fields;
  assert.deepEqual([g.title, g.area, g.category, g.availability], ["2 Storey House Taman Contoh Puchong", "Puchong", undefined, undefined]);
  // Status words only count on a line of their own
  for (const [line, want] of [["NOT AVAILABLE", "Withdrawn"], ["UNIT NOT AVAILABLE ❌", "Withdrawn"], ["HOLD FOR SALE", "Reserved"], ["SOLD", "Sold"], ["REOPEN", "Recheck Required"], ["Fully sold project next door", undefined]])
    assert.equal(parseListing(ad(line, "Vista Contoh, Rawang")).fields.availability, want, line);
  assert.equal(parseListing(ad("REOPEN", "3 STOREY LINK HOUSE\nTaman Contoh,\nBatu Caves, Selangor")).fields.title, "3 STOREY LINK HOUSE, Taman Contoh");
  assert.equal(parseListing("CHEAPEST UNIT\nRM300k").fields.title, "CHEAPEST UNIT"); // nothing better is stated
  assert.equal(parseListing(ad("FOR SALE", "Pangsapuri Contoh Sg Besi KL")).fields.area, "Sungai Besi");
  assert.equal(parseListing(ad("FOR SALE", "2 Storey Taman Desa Serdang")).fields.area, "Serdang");
});

test("what a tenant pays, guard fees and commission are not an offer to rent", () => {
  const f = parseListing("FOR SALE\nShop Lot Contoh, Ampang Selangor\nAsking RM950,000\nTenanted at RM 5,500/month\nGated & Guarded (RM70/Month)\nRM5,000 solid commission. No COA required");
  assert.deepEqual([f.fields.transaction_type, f.fields.rental_price, f.fields.coa_status], ["For Sale", undefined, undefined]);
  assert.match(f.review.join(" "), /RM5,500 a month is mentioned/);
  const both = parseListing("For Sale / Rent\nVista Contoh, Ampang\nPrice RM500k\nRental RM2,000").fields;
  assert.deepEqual([both.transaction_type, both.rental_price], ["For Sale / Rent", "2000"]);
  assert.equal(parseListing("For sale\nTeres Contoh Beranang RM590k\nLand Size: 3.208 sq ft").fields.land_sqft, "3208");
});
