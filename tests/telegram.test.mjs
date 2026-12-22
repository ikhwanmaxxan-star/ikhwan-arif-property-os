import assert from "node:assert/strict";
import { test } from "node:test";
import { readUpdate } from "../src/lib/telegram.ts";

const channel = { id: -1001234, type: "channel", title: "Contoh Channel", username: "Contoh" };
const LISTING = "Condo Wangsa Maju\nRM480k 3R2B";
const at = Date.UTC(2026, 11, 5, 20) / 1000; // 6 December in Malaysia
const post = (x = {}) => ({ message_id: 7, date: at, chat: channel, text: LISTING, ...x });
const dm = (x = {}) => ({ message_id: 1, date: at, chat: { id: 55, type: "private" }, from: { id: 55 }, text: LISTING, ...x });

test("channel post: link, channel name and Malaysian date are kept", () => {
  const e = readUpdate({ channel_post: post() });
  const f = e.drafts[0].fields;
  assert.deepEqual([e.type, e.chat_id, f.source_url, f.source_channel, f.posted_on, f.asking_price], ["post", -1001234, "https://t.me/Contoh/7", "Contoh Channel", "2026-12-06", "480000"]);
  assert.equal(readUpdate({ channel_post: post({ chat: { ...channel, username: undefined } }) }).drafts[0].fields.source_url, "https://t.me/c/1234/7");
});
test("an edited price keeps the same key, also when forwarded by hand", () => {
  const key = (e) => e.drafts[0].fields.source_key;
  const a = key(readUpdate({ channel_post: post() }));
  assert.equal(key(readUpdate({ edited_channel_post: post({ text: LISTING.replace("480", "450") }) })), a);
  assert.equal(key(readUpdate({ message: dm({ forward_origin: { type: "channel", chat: channel, message_id: 7, date: at } }) })), a);
});
test("several properties in one post get their own keys", () => {
  const e = readUpdate({ channel_post: post({ text: "Listing Cheras for sale\n1. Condo A RM400k\n2. Condo B RM500k" }) });
  assert.deepEqual(e.drafts.map((d) => d.fields.source_key), ["u:https://t.me/contoh/7", "u:https://t.me/contoh/7#2"]);
});
test("what is never read", () => {
  assert.equal(readUpdate({ channel_post: post({ has_protected_content: true }) }), null, "protected content");
  assert.equal(readUpdate({ channel_post: post({ forward_origin: { type: "channel", chat: { id: -1009, type: "channel" }, message_id: 1, date: at } }) }), null, "another channel's post");
  assert.equal(readUpdate({ message: dm({ chat: { id: -5, type: "supergroup" } }) }), null, "groups");
  assert.equal(readUpdate({ my_chat_member: { chat: { id: -5, type: "group" } } }), null);
  assert.equal(readUpdate({ channel_post: post({ text: undefined }) }), null, "photos without text");
  assert.equal(readUpdate({}), null);
});
test("channel chatter is not a listing", () => {
  for (const text of ["Selamat pagi semua", "Seminar RM500000 prize"]) assert.ok(readUpdate({ channel_post: post({ text }) }).drafts.every((d) => d.error), text);
});
test("start codes and bot membership", () => {
  assert.deepEqual(readUpdate({ message: dm({ text: "/start abc123" }) }), { type: "start", chat_id: 55, code: "abc123" });
  assert.equal(readUpdate({ my_chat_member: { chat: channel, new_chat_member: { status: "administrator" } } }).active, true);
  assert.equal(readUpdate({ my_chat_member: { chat: channel, new_chat_member: { status: "left" } } }).active, false);
});
