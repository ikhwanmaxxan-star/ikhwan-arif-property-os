import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import { readWebhook, validSignature } from "../src/lib/assistant/webhook.ts";

const AT = 1766300000;
const change = (value, field = "messages") => ({ changes: [{ field, value: { messaging_product: "whatsapp", metadata: { display_phone_number: "60100000000", phone_number_id: "777" }, ...value } }] });
const body = (...entry) => ({ object: "whatsapp_business_account", entry });
const msg = (extra, contacts = [{ profile: { name: "Aminah" }, wa_id: "60123456780" }]) =>
  body(change({ contacts, messages: [{ from: "60123456780", id: "wamid.1", timestamp: String(AT), type: "text", text: { body: "Salam" }, ...extra }] }));
const referral = { source_type: "ad", source_id: "120200", headline: "Nak jual rumah?", ctwa_clid: "click1" };

test("an ad enquiry carries its ad", () => {
  assert.deepEqual(readWebhook(msg({ referral })), [{ kind: "message", number_id: "777", message_id: "wamid.1", contact: "60123456780", phone: "60123456780", name: "Aminah",
    at: new Date(AT * 1000).toISOString(), text: "Salam", media: null, ad: { id: "120200", headline: "Nak jual rumah?", click_id: "click1" } }]);
});
test("a post, or no referral, is not an ad", () => {
  assert.equal(readWebhook(msg({ referral: { ...referral, source_type: "post" } }))[0].ad, null);
  assert.equal(readWebhook(msg({}))[0].ad, null);
});
test("voice notes and pictures have no readable text", () => {
  for (const type of ["audio", "image", "document", "location"]) {
    const [e] = readWebhook(msg({ type, text: undefined, [type]: { id: "x" } }));
    assert.deepEqual([e.text, e.media], [null, type]);
  }
});
test("a pressed button counts as text, a reaction as nothing", () => {
  assert.equal(readWebhook(msg({ type: "button", text: undefined, button: { text: "Ya" } }))[0].text, "Ya");
  assert.equal(readWebhook(msg({ type: "interactive", text: undefined, interactive: { button_reply: { title: "Nak" } } }))[0].text, "Nak");
  assert.deepEqual(readWebhook(msg({ type: "reaction", text: undefined, reaction: { emoji: "x" } })), []);
});
test("a client who hides their number is still recognised", () => {
  const [e] = readWebhook(msg({ from: undefined, from_user_id: "MY.abc" }, [{ profile: { name: "Aminah" }, user_id: "MY.abc" }]));
  assert.deepEqual([e.contact, e.phone, e.name], ["MY.abc", null, "Aminah"]);
  const [both] = readWebhook(msg({ from_user_id: "MY.abc" }));
  assert.deepEqual([both.contact, both.phone], ["MY.abc", "60123456780"]);
});
test("a reply typed on the phone is an echo to the client", () => {
  const echo = { from: "60100000000", to: "60123456780", id: "wamid.9", timestamp: String(AT), type: "text", text: { body: "Saya call kejap lagi" } };
  for (const key of ["message_echoes", "messages"])
    assert.deepEqual(readWebhook(body(change({ [key]: [echo] }, "smb_message_echoes"))), [{ kind: "echo", number_id: "777", message_id: "wamid.9", contact: "60123456780", phone: "60123456780", at: new Date(AT * 1000).toISOString(), text: "Saya call kejap lagi" }]);
});
test("delivery receipts are read", () => {
  assert.deepEqual(readWebhook(body(change({ statuses: [{ id: "wamid.5", status: "delivered" }, { id: "wamid.6", status: "odd" }] }))), [{ kind: "receipt", number_id: "777", message_id: "wamid.5", status: "delivered" }]);
});
test("every entry is read", () => assert.equal(readWebhook(body(...msg({}).entry, ...msg({ id: "wamid.2" }).entry)).length, 2));
test("groups, history and nonsense give nothing", () => {
  assert.deepEqual(readWebhook(msg({ group_id: "g1" })), []);
  for (const f of ["history", "smb_app_state_sync"]) assert.deepEqual(readWebhook(body(change({ messages: [{ from: "601", id: "x", timestamp: "1", type: "text", text: { body: "x" } }] }, f))), []);
  for (const b of [null, 1, "x", {}, { entry: 1 }, { entry: [null] }, { entry: [{ changes: [{ field: "messages" }] }] }, body(change({ messages: [null, {}] }))]) assert.deepEqual(readWebhook(b), []);
});
test("only Meta's own signature is accepted", () => {
  const raw = '{"a":1}', good = `sha256=${createHmac("sha256", "s").update(raw).digest("hex")}`;
  assert.ok(validSignature(raw, good, "s"));
  for (const [r, h] of [['{"a":2}', good], [raw, null], [raw, "sha256=ab"], [raw, good.slice(7)]]) assert.ok(!validSignature(r, h, "s"));
});
