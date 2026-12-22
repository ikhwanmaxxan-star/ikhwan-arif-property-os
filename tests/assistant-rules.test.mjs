import assert from "node:assert/strict";
import { test } from "node:test";
import { EMPTY_FACTS, isOptOut, mergeFacts, nextStep, replyProblems, scoreOf } from "../src/lib/assistant/rules.ts";

const owner = { ...EMPTY_FACTS, ownership: "owner" };
const quiet = { opt_out: false, wants_human: false, complaint: false, cannot_answer: false };
const p = (reply, said = [], first = false) => replyProblems(reply, said, first).length;

test("score follows the agreed table", () => {
  assert.equal(scoreOf({ ...owner, timeline: "1-3 Months", wants_consultation: true }), "Hot");
  assert.equal(scoreOf({ ...owner, timeline: "Immediate", wants_consultation: null }), "Warm");
  assert.equal(scoreOf({ ...owner, timeline: "3-6 Months", wants_consultation: true }), "Warm");
  assert.equal(scoreOf({ ...owner, timeline: "Just Exploring", wants_consultation: true }), "Cold");
  assert.equal(scoreOf({ ...owner, timeline: "Over 12 Months" }), "Cold");
  assert.equal(scoreOf({ ...owner, ownership: "family" }), "Warm");
});
test("nobody but an owner is scored", () => {
  for (const ownership of ["unknown", "agent", "buyer", "tenant"]) assert.equal(scoreOf({ ...owner, ownership, timeline: "Immediate", wants_consultation: true }), null);
});
test("a plain opt-out is recognised without the AI", () => {
  for (const t of ["STOP", "stop.", "Berhenti", "tak berminat", "Tidak berminat, terima kasih", "not interested", "jangan mesej saya lagi", "unsubscribe"]) assert.ok(isOptOut(t), t);
});
test("words that only look like an opt-out are not", () => {
  for (const t of ["tak berminat nak jual murah", "bus stop depan rumah", "saya nak berhenti kerja sebab tu jual", ""]) assert.ok(!isOptOut(t), t);
});
test("one short question is fine; two, or a long message, are not", () => {
  assert.equal(p("Baik, rumah tu di kawasan mana ya?"), 0);
  assert.equal(p("Di mana? Jenis apa?"), 1);
  assert.equal(p("x".repeat(601)), 1);
  assert.equal(p("  "), 1);
});
test("only a figure the client wrote may be repeated", () => {
  assert.equal(p("Rumah macam ni boleh dapat RM550k"), 1);
  assert.equal(p("Dalam 550 ribu rasanya"), 1);
  assert.equal(p("Around half a million, 1.2m at most"), 1);
  assert.equal(p("Noted, harga RM550,000 ya", ["nak jual 550k"]), 0);
  assert.equal(p("Noted, RM550k", ["harga 550"]), 0);
  assert.equal(p("Noted, RM1.2 juta", ["RM1,200,000 boleh?"]), 0);
  assert.equal(p("Boleh naik 10% lagi"), 1);
  assert.equal(p("3 bilik, 1,200 sqft, siap 2024. Noted"), 0);
});
test("promises are caught, honest refusals are not", () => {
  for (const t of ["Kami jamin rumah terjual", "We guarantee a quick sale", "Rumah pasti terjual"]) assert.equal(p(t), 1, t);
  for (const t of ["Kami tak boleh jamin jualan", "We can't guarantee a sale"]) assert.equal(p(t), 0, t);
});
test("the assistant never confirms a time itself", () => {
  for (const t of ["Appointment confirmed esok 3pm", "Temu janji anda telah disahkan", "Jumpa esok pukul 3 ya"]) assert.equal(p(t), 1, t);
  for (const t of ["Ikhwan akan sahkan temu janji nanti", "The appointment will be confirmed by Ikhwan", "Boleh jumpa pada hari apa?"]) assert.equal(p(t), 0, t);
});
test("it never claims to be a person", () => assert.equal(p("Saya bukan robot"), 1));
test("the first message says who is writing", () => {
  assert.equal(p("Salam, nak jual rumah ke?", [], true), 1);
  assert.equal(p("Salam, saya pembantu AI kepada Ikhwan Arif (REN 35921). Adakah anda pemilik rumah ini?", [], true), 0);
});
test("a known fact is replaced only by another fact", () => {
  const known = { ...owner, expected_price: 550000, wants_consultation: true };
  assert.deepEqual(mergeFacts(known, EMPTY_FACTS), known);
  assert.equal(mergeFacts(known, { ...EMPTY_FACTS, expected_price: 500000 }).expected_price, 500000);
  assert.equal(mergeFacts(known, { ...EMPTY_FACTS, wants_consultation: false }).wants_consultation, false);
});
test("Ikhwan is called in when needed", () => {
  for (const k of ["wants_human", "complaint", "cannot_answer"]) { const s = nextStep(owner, owner, { ...quiet, [k]: true }); assert.ok(s.stop, k); assert.equal(s.alerts.length, 1, k); }
  for (const ownership of ["agent", "buyer", "tenant"]) assert.ok(nextStep(EMPTY_FACTS, { ...EMPTY_FACTS, ownership }, quiet).stop, ownership);
});
test("a new Hot lead or proposed time alerts once and the chat goes on", () => {
  const hot = { ...owner, timeline: "Immediate", wants_consultation: true }, timed = { ...hot, preferred_time: "Sabtu 10 pagi" };
  assert.deepEqual([nextStep(owner, hot, quiet).stop, nextStep(owner, hot, quiet).alerts.length], [false, 1]);
  assert.equal(nextStep(hot, timed, quiet).alerts.length, 1);
  assert.equal(nextStep(timed, { ...timed, preferred_time: "Ahad" }, quiet).alerts.length, 1);
  assert.deepEqual(nextStep(timed, timed, quiet), { stop: false, optOut: false, alerts: [] });
});
test("an opt-out in other words ends the chat quietly", () => assert.deepEqual(nextStep(owner, owner, { ...quiet, opt_out: true }), { stop: true, optOut: true, alerts: [] }));
