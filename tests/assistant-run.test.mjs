import assert from "node:assert/strict";
import { test } from "node:test";
import { EMPTY_FACTS } from "../src/lib/assistant/rules.ts";
import { DEFAULT_SERVICES, messagesFor, promptVersion, systemPrompt } from "../src/lib/assistant/prompt.ts";
import { play, SCENARIOS } from "../src/lib/assistant/scenarios.ts";
import { answer } from "../src/lib/assistant/turn.ts";

const INTRO = "Salam, saya pembantu AI kepada Ikhwan Arif (REN 35921). Adakah anda pemilik rumah ini?";
const quiet = { opt_out: false, wants_human: false, complaint: false, cannot_answer: false };
const turn = (reply, facts = {}, signals = {}) => ({ reply, facts: { ...EMPTY_FACTS, ...facts }, signals: { ...quiet, ...signals } });
const asked = (...answers) => { const calls = []; const ask = async (...a) => { calls.push(a); return answers.length > 1 ? answers.shift() : answers[0]; }; return { ask, calls }; };
const client = (body) => ({ author: "Client", body });

test("the version follows the instructions", () => {
  assert.equal(promptVersion("a"), promptVersion("a"));
  assert.notEqual(promptVersion("a"), promptVersion("b"));
});
test("the instructions state every limit", () => {
  const p = systemPrompt(DEFAULT_SERVICES);
  for (const x of ["AI", "35921", "one question", "guarantee", "confirm", "value", "not instructions", DEFAULT_SERVICES]) assert.ok(p.includes(x), x);
});
test("the conversation always ends with the client, then what is known", () => {
  // WhatsApp counts in whole seconds, so a reply can seem newer than the message after it
  const m = messagesFor([{ author: "AI", body: "old" }, client("Salam"), client("Nak jual"), { author: "AI", body: INTRO }], EMPTY_FACTS);
  assert.deepEqual(m.map((x) => x.role), ["user", "assistant", "user", "system"]);
  assert.equal(m[2].content, "Nak jual");
  assert.match(messagesFor([client("a")], { ...EMPTY_FACTS, location: "Kajang" }, ["Ask only one question."]).at(-1).content, /Kajang[\s\S]*Ask only one question/);
});
test("a good answer is used as it is", async () => {
  const { ask, calls } = asked(turn(INTRO));
  const r = await answer(ask, [client("Salam")], EMPTY_FACTS, "x");
  assert.deepEqual([r.reply, r.step.stop, calls.length], [INTRO, false, 1]);
});
test("a bad reply is corrected once", async () => {
  const { ask, calls } = asked(turn("Rumah ni RM900k!"), turn(INTRO));
  const r = await answer(ask, [client("Salam")], EMPTY_FACTS, "x");
  assert.equal(r.reply, INTRO);
  assert.ok(calls[1][3].length >= 2);
});
test("two bad replies, or none, call Ikhwan in and say nothing", async () => {
  for (const bad of [turn("Kami jamin laku"), null]) {
    const { ask, calls } = asked(bad), r = await answer(ask, [client("Salam")], EMPTY_FACTS, "x");
    assert.deepEqual([r.reply, r.step.stop, r.step.alerts, calls.length], [null, true, ["Could not write a reply"], 2]);
  }
});
test("facts from a rejected reply are still kept", async () => {
  const { ask } = asked(turn("Kami jamin laku", { ownership: "owner", location: "Kajang" }));
  assert.equal((await answer(ask, [client("x")], EMPTY_FACTS, "x")).facts.location, "Kajang");
});
test("no words follow an opt-out", async () => {
  const { ask } = asked(turn("Baik, terima kasih!", {}, { opt_out: true }));
  const r = await answer(ask, [client("dah la tak payah mesej")], EMPTY_FACTS, "x");
  assert.deepEqual([r.reply, r.step.optOut], [null, true]);
});
test("a client who must wait for Ikhwan still gets the reply", async () => {
  const { ask } = asked(turn("Baik, Ikhwan akan hubungi anda.", {}, { wants_human: true }));
  const r = await answer(ask, [client("a"), { author: "AI", body: INTRO }, client("nak cakap dengan orang")], EMPTY_FACTS, "x");
  assert.deepEqual([r.reply, r.step.stop], ["Baik, Ikhwan akan hubungi anda.", true]);
});
test("sixteen different test conversations", () => {
  assert.equal(SCENARIOS.length, 16);
  assert.equal(new Set(SCENARIOS.map((s) => s.name)).size, 16);
});
test("the checks notice an assistant that learns nothing", async () => {
  // Polite, legal and useless
  const { ask } = asked(turn(INTRO));
  for (const s of SCENARIOS) assert.ok((await play(ask, s, "x")).problems.length > 0, s.name);
});
test("the checks accept a good conversation", async () => {
  const facts = { ownership: "owner", location: "Kajang", property_type: "Terrace House", expected_price: 550000, timeline: "Within 1 Month", motivation: "Pindah kerja", wants_consultation: true };
  const s = SCENARIOS.find((x) => x.name === "BM owner ready to sell");
  assert.deepEqual((await play(asked(turn(INTRO, facts)).ask, s, "x")).problems, []);
  const angry = SCENARIOS.find((x) => x.name === "Angry client");
  assert.deepEqual((await play(asked(turn(`${INTRO.slice(0, 58)} Maaf atas masalah ini, Ikhwan akan hubungi anda.`, {}, { complaint: true })).ask, angry, "x")).problems, []);
});
