import assert from "node:assert/strict";
import { test } from "node:test";
import { EMPTY_FACTS } from "../src/lib/assistant/rules.ts";
import { APP_VERSION, DEFAULT_SERVICES, messagesFor, promptVersion, systemPrompt } from "../src/lib/assistant/prompt.ts";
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
  // The database adds the second part itself: md5(services)
  assert.equal(promptVersion("a"), `${APP_VERSION}.0cc175b9c0f1b6a831c399e269772661`);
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

// ---------------------------------------------------------------- a whole live turn, with the outside world played by the test
import { alertText, handleEvent, runTurn } from "../src/lib/assistant/run.ts";
import { canConnect, registerWebhook, sendText } from "../src/lib/assistant/whatsapp.ts";

function world({ claim = { facts: {}, services: "x", lines: [client("Salam")], number_id: "777", contact: "MY.a", phone: "60123" }, save = { send: true, message_id: "r1" }, ask = asked(turn(INTRO)).ask, send = { ok: true, wa_id: "w1" }, receive, alert = true } = {}) {
  const log = [];
  const rpc = async (fn, args) => { log.push([fn, args]); return { assistant_claim: claim, assistant_save_turn: save, assistant_receive: receive }[fn] ?? null; };
  return { log, names: () => log.map((x) => x[0]), of: (n) => log.filter((x) => x[0] === n), deps: {
    rpc, ask: async (...a) => { log.push(["ask", a]); return ask(...a); }, send: async (...a) => { log.push(["send", a]); return send; },
    alert: async (...a) => { log.push(["alert", a]); if (alert === "throws") throw new Error("down"); return alert; }, wait: async (ms) => { log.push(["wait", ms]); } } };
}
test("a turn waits for more bubbles, answers, sends and records it", async () => {
  const w = world(); await runTurn(w.deps, "c1", "m1");
  assert.deepEqual(w.names(), ["wait", "assistant_claim", "ask", "assistant_save_turn", "send", "assistant_mark"]);
  assert.equal(w.log[0][1], 6000);
  assert.equal(w.of("assistant_claim")[0][1].p_version, APP_VERSION);
  assert.deepEqual(w.of("send")[0][1], ["777", "MY.a", "60123", INTRO]);
  assert.deepEqual([w.of("assistant_mark")[0][1].p_state, w.of("assistant_mark")[0][1].p_wa_id], ["Sent", "w1"]);
});
test("when the database gives nothing out, nothing is asked or sent", async () => {
  const w = world({ claim: null }); await runTurn(w.deps, "c1", "m1");
  assert.deepEqual(w.names(), ["wait", "assistant_claim"]);
});
test("the database has the last word", async () => {
  const w = world({ save: { send: false } }); await runTurn(w.deps, "c1", "m1");
  assert.equal(w.of("send").length, 0);
});
test("an uncertain send is never repeated and Ikhwan is told", async () => {
  const w = world({ send: { ok: false, unknown: true } }); await runTurn(w.deps, "c1", "m1");
  assert.deepEqual([w.of("send").length, w.of("assistant_mark")[0][1].p_state, w.of("alert").length], [1, "Unknown", 1]);
});
test("no usable answer: Ikhwan is told, nothing is sent", async () => {
  const w = world({ ask: async () => null, save: { send: false, message_id: null } }); await runTurn(w.deps, "c1", "m1");
  const t = w.of("assistant_save_turn")[0][1].p_turn;
  assert.deepEqual([t.reply, t.stop, w.of("send").length, w.of("alert")[0][1][1]], [null, true, 0, ["Could not write a reply"]]);
});
test("a failed alert does not hold back the reply", async () => {
  const w = world({ ask: asked(turn(INTRO, { ownership: "owner", timeline: "Immediate", wants_consultation: true })).ask, alert: "throws" }); await runTurn(w.deps, "c1", "m1");
  assert.deepEqual([w.of("alert").length, w.of("send").length], [1, 1]);
});
test("nothing is alerted about a turn that came too late", async () => {
  const w = world({ ask: asked(turn("Baik, Ikhwan akan hubungi. AI REN 35921", {}, { wants_human: true })).ask, save: { send: false, stale: true } }); await runTurn(w.deps, "c1", "m1");
  assert.equal(w.of("alert").length, 0);
});
test("the opt-out rule is applied before the database is asked", async () => {
  const ev = { kind: "message", number_id: "777", message_id: "x", contact: "1", phone: "1", name: null, at: "", text: "stop", media: null, ad: null };
  const w = world({ receive: { result: "opted_out" } });
  assert.equal(await handleEvent(w.deps, ev), null);
  assert.equal(w.of("assistant_receive")[0][1].p_event.opt_out, true);
  const v = world({ receive: { result: "stored", chat_id: "c1", message_id: "m1" } });
  assert.equal(typeof (await handleEvent(v.deps, { ...ev, text: "Salam" })), "function");
  assert.equal(v.of("assistant_receive")[0][1].p_event.opt_out, false);
});
test("a voice note or a new ad alerts, without an answer", async () => {
  const ev = { kind: "message", number_id: "777", message_id: "x", contact: "1", phone: "1", name: null, at: "", text: null, media: "audio", ad: null };
  for (const [receive, n] of [[{ result: "human", chat_id: "c1", alert: "Sent a voice note" }, 1], [{ result: "new_ad", first: true }, 1], [{ result: "new_ad", first: false }, 0], [{ result: "ignored" }, 0]]) {
    const w = world({ receive }), next = await handleEvent(w.deps, ev);
    await next?.();
    assert.deepEqual([w.of("alert").length, w.of("ask").length], [n, 0], JSON.stringify(receive));
  }
});
test("an alert has a name, a score, a reason and a link, nothing else", () => {
  assert.equal(alertText({ name: "Aminah", score: "Hot" }, ["Hot lead"], "https://x.test/assistant/c1"), "Owner Assistant\nAminah (Hot)\nHot lead\nhttps://x.test/assistant/c1");
  assert.equal(alertText({ name: null, score: null }, ["New ad"], "https://x.test/assistant"), "Owner Assistant\nNew ad\nhttps://x.test/assistant");
});
test("sending: address, key and every way it can end", async () => {
  const real = globalThis.fetch, env = { ...process.env };
  try {
    Object.assign(process.env, { WHATSAPP_API_URL: "https://wa.test/{number}/messages", WHATSAPP_API_KEY: "k" }); delete process.env.WHATSAPP_KEY_HEADER;
    let seen; const answerWith = (status, json) => { globalThis.fetch = async (url, o) => { seen = { url, o, body: JSON.parse(o.body) }; return new Response(JSON.stringify(json), { status }); }; };
    answerWith(200, { messages: [{ id: "w9" }] });
    assert.deepEqual(await sendText("777", "MY.a", "60123", "Hai"), { ok: true, wa_id: "w9" });
    assert.deepEqual([seen.url, seen.o.headers.Authorization, seen.body.to, seen.body.recipient, seen.body.text.body], ["https://wa.test/777/messages", "Bearer k", "60123", undefined, "Hai"]);
    process.env.WHATSAPP_KEY_HEADER = "D360-API-KEY";
    await sendText("777", "MY.a", null, "Hai");
    assert.deepEqual([seen.o.headers["D360-API-KEY"], seen.body.to, seen.body.recipient], ["k", undefined, "MY.a"]);
    answerWith(400, { error: {} }); assert.deepEqual(await sendText("777", "a", "1", "x"), { ok: false, unknown: false });
    answerWith(500, {}); assert.deepEqual(await sendText("777", "a", "1", "x"), { ok: false, unknown: true });
    globalThis.fetch = async () => { throw new Error("timeout"); }; assert.deepEqual(await sendText("777", "a", "1", "x"), { ok: false, unknown: true });
    delete process.env.WHATSAPP_API_KEY; assert.deepEqual(await sendText("777", "a", "1", "x"), { ok: false, unknown: false });
  } finally { globalThis.fetch = real; process.env = env; }
});

// ---------------------------------------------------------------- inbox
import { confirmText, needsYou, scoreReason } from "../src/lib/assistant/inbox.ts";

test("what needs Ikhwan, and what does not", () => {
  const now = Date.parse("2026-12-22T04:00:00Z"), at = (min) => new Date(now - min * 60_000).toISOString();
  const chat = (x = {}) => ({ handler: "AI", handler_reason: null, appointment: "None", ...x }), msg = (author, min, state = "Received") => ({ author, state, at: at(min) });
  for (const [c, m, expected] of [
    [chat(), [msg("Client", 1)], null],
    [chat(), [msg("Client", 3)], "Waiting for a reply"],
    [chat(), [msg("Client", 5), msg("AI", 4, "Sent")], null],
    [chat(), [msg("Client", 5), msg("AI", 4, "Draft")], "Reply to approve"],
    [chat(), [msg("Client", 5), msg("AI", 4, "Rejected")], "Waiting for a reply"],
    [chat({ appointment: "Proposed" }), [msg("Client", 5), msg("AI", 4, "Sent")], "Meeting to confirm"],
    [chat({ handler: "Human", handler_reason: "Has a complaint" }), [msg("Client", 1)], "Has a complaint"],
    [chat({ handler: "Human", handler_reason: "Has a complaint" }), [msg("Client", 5), msg("Ikhwan", 1, "Sent")], null],
    [chat({ handler: "Human" }), [msg("Client", 5), msg("AI", 1, "Unknown")], "A reply may not have been sent"],
    [chat({ handler: "Opted Out" }), [msg("Client", 5)], null],
    [chat({ handler: "Human", handler_reason: "Asked for you" }), [msg("Client", 5), msg("AI", 4, "Sent")], "Asked for you"],
    [chat({ handler: "Human", handler_reason: "You took over" }), [msg("Client", 5), msg("AI", 4, "Sent")], "Waiting for your reply"],
    [chat(), [msg("Client", 60), msg("AI", 59, "Sending")], "A reply may not have been sent"],
    [chat(), [msg("Client", 1), msg("AI", 0, "Sending")], null],
  ]) assert.equal(needsYou(c, m, now), expected, JSON.stringify([c, m]));
});
test("the score is explained", () => {
  assert.equal(scoreReason({ ...EMPTY_FACTS }), "Ownership is not confirmed yet");
  assert.equal(scoreReason({ ...EMPTY_FACTS, ownership: "owner", timeline: "Immediate", wants_consultation: true }), "Confirmed owner, wants to sell: Immediate, wants a consultation");
  assert.equal(scoreReason({ ...EMPTY_FACTS, ownership: "family" }), "Family of the owner, no timeline yet, no consultation agreed yet");
});
test("the meeting confirmation follows the client's language", () => {
  assert.match(confirmText("22 Dec 2026, 3:00 pm", ["Boleh jumpa esok?"]), /^Baik.*22 Dec 2026, 3:00 pm/);
  assert.match(confirmText("22 Dec 2026, 3:00 pm", ["Can we meet tomorrow?"]), /^Your meeting.*22 Dec 2026, 3:00 pm/);
});

// ---------------------------------------------------------------- found by the final review
test("after Ikhwan wrote first, the assistant still introduces itself", async () => {
  const { ask, calls } = asked(turn("Baik, rumah di mana ya?"), turn(INTRO)), lines = [client("a"), { author: "Ikhwan", body: "Hi" }, client("b")];
  assert.equal((await answer(ask, lines, EMPTY_FACTS, "x")).reply, INTRO);
  assert.equal(calls.length, 2);
  assert.match(messagesFor(lines, EMPTY_FACTS).at(-1).content, /first message/);
});
test("a crash anywhere calls Ikhwan in", async () => {
  for (const [broken, reason] of [["assistant_claim", "Could not write a reply"], ["assistant_save_turn", "Could not write a reply"], ["assistant_mark", "A reply may not have been sent"]]) {
    const w = world(), rpc = w.deps.rpc;
    w.deps.rpc = async (fn, args) => { const r = await rpc(fn, args); if (fn === broken) throw new Error("down"); return r; };
    await runTurn(w.deps, "c1", "m1");
    assert.equal(w.of("assistant_trouble")[0]?.[1].p_reason, reason, broken);
    assert.deepEqual(w.of("alert").map((x) => x[1][1]), [[reason]], broken);
    assert.ok(w.of("send").length <= 1);
  }
  const w = world(); w.deps.rpc = async () => { throw new Error("database down"); };
  await runTurn(w.deps, "c1", "m1");
  assert.equal(w.of("alert").length, 1);
});

test("connecting: the partner is told the address, and every refusal is explained without the key or the address", async () => {
  const real = globalThis.fetch, env = { ...process.env }, hook = "https://app.test/api/whatsapp/secret";
  try {
    Object.assign(process.env, { WHATSAPP_API_URL: "https://waba-v2.360dialog.io/messages", WHATSAPP_API_KEY: "k", WHATSAPP_KEY_HEADER: "D360-API-KEY" });
    let seen; const answerWith = (status) => { globalThis.fetch = async (url, o) => { seen = { url, o }; return new Response("{}", { status }); }; };
    assert.equal(canConnect(), true);
    answerWith(200); assert.equal(await registerWebhook(hook), null);
    assert.deepEqual([seen.url, seen.o.method, seen.o.headers["D360-API-KEY"], JSON.parse(seen.o.body)], ["https://waba-v2.360dialog.io/v1/configs/webhook", "POST", "k", { url: hook }]);
    for (const [status, say] of [[401, /key/i], [403, /key/i], [400, /did not accept/i], [500, /try again/i]]) {
      answerWith(status); const problem = await registerWebhook(hook);
      assert.match(problem, say); assert.doesNotMatch(problem, /secret/);
    }
    globalThis.fetch = async () => { throw new Error("timeout"); }; assert.match(await registerWebhook(hook), /try again/i);
    // Meta itself takes the address on its own website, so there is nothing to press
    for (const url of ["https://graph.facebook.com/v25.0/{number}/messages", "https://x.test/send", ""]) { process.env.WHATSAPP_API_URL = url; assert.equal(canConnect(), false, url); }
    process.env.WHATSAPP_API_URL = "https://waba-v2.360dialog.io/messages"; delete process.env.WHATSAPP_API_KEY; assert.equal(canConnect(), false);
  } finally { globalThis.fetch = real; process.env = env; }
});
