import assert from "node:assert/strict";
import test from "node:test";
import { distanceKm, qualify, sellerNote, sellerSource } from "../src/lib/assistant/btp-seller.ts";

const valid = { role: "owner", state: "kl", timing: "soon", pin: "3.100000, 101.710386" };
test("only explicitly tagged links receive attribution", () => {
  for (const code of [undefined, "BTP-C", ["BTP-A","BTP-B"], "", "A"]) assert.equal(sellerSource(code), null);
  assert.deepEqual(sellerSource("BTP-A","{{ad.id}}"), {code:"BTP-A", adId:""});
  assert.equal(sellerSource("BTP-B", "12345x").adId, "");
});
test("both states use the same distance gate before rounding", () => {
  for (const state of ["kl","sg"]) {
    const at = n => ({...valid,state,pin:(3.101645+n/6371.0088*180/Math.PI)+", 101.710386"});
    assert.equal(typeof qualify(at(9.99999)), "object");
    assert.equal(typeof qualify(at(10.00001)), "string");
    assert.equal(typeof qualify({...valid,state,pin:""}), "string");
  }
  assert.equal(distanceKm("3.101645,101.710386"), 0);
  for (const pin of [null, "101.71, 3.1", "3.12,NaN", "3.1,181", "3.0,101.2 hello"]) assert.equal(distanceKm(pin), null);
});
test("agent, proxy, non-seller, missing or out-of-area answers cannot qualify", () => {
  for(const change of [{role:"agent"},{role:"other"},{role:undefined},{timing:"future"},{timing:"price"},{timing:""},{state:"other"},{pin:"3.8,101.7"}]) {
    assert.equal(sellerNote(sellerSource("BTP-A"),{...valid,...change},"Demo").about,undefined);
  }
});
test("source and original Meta ID are searchable, no raw pin or form URL is recorded", () => {
  const ad="120250812049850003";
  for(const code of ["BTP-A","BTP-B"]){
    const note=sellerNote(sellerSource(code,ad),{...valid, role:"joint",timing:"later"},"Taman Demo");
    assert.ok(note.about.startsWith("["+code+" / "+ad+"] Taman Demo, KL"));
    assert.match(note.about,/Pemilik bersama.*31-90 hari/);
    assert.doesNotMatch(note.about,/101.710386|https/);
    assert.ok(note.about.length<=300);
  }
  assert.ok(sellerNote(sellerSource("BTP-B"),valid,"A".repeat(121)).error);
});
