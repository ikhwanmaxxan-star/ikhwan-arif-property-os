import assert from "node:assert/strict";
import { test } from "node:test";
import { readMessage } from "../src/lib/classify.ts";
import { isTelegramExport, mergeChats, messageText, readChat, readExport } from "../src/lib/telegram-export.ts";

const kind = (t) => readMessage(t).kind;
const one = (t) => { const r = readMessage(t); assert.equal(r.drafts.length, 1, t); return r.drafts[0].fields; };

test("messages are sorted into kinds", () => {
  for (const [want, text] of [
    ["WTS", "WTS Double Storey Terrace Shah Alam RM580,000 freehold non bumi 4 bedrooms"], ["WTS", "🔥🔥 DST Setia Alam 🔥🔥\n22x75\n4R3B\nRM650K nego\nAli 012-3456789"],
    ["WTS", "Condo Wangsa Maju 3R2B RM480K, LRT\nWe also accept WTB / WTR requests"], ["WTS", "Urgent sale! Looking for buyer. Semi-D Klang 5R4B RM1.2mil"],
    ["WTB", "WTB Double Storey Shah Alam\nBudget RM600,000\nFreehold\nNon Bumi\nMinimum 4 Bedrooms"], ["WTB", "My buyer looking for condo in Subang Jaya below 500k 3 rooms"], ["WTB", "Mencari rumah teres Kajang bajet 450k"],
    ["WTB", "Hi agents, looking for landed Puchong budget 800k"], ["For Rent", "Condo Cheras for rent RM1,800/month fully furnished 3R2B"], ["For Rent", "Rumah untuk disewa, Bangi, RM1300 sebulan, 3 bilik"],
    ["Want To Rent", "WTR condo Wangsa Maju budget 1800 3 bilik"], ["Want To Rent", "Cari rumah sewa area Bangi bajet RM1200"], ["Auction", "LELONG BANK\nApartment Klang 3R2B\nReserve price RM210,000"], ["New Project", "NEW LAUNCH condo Cyberjaya from RM399k freehold 3R2B"],
    ["Irrelevant", "Selamat pagi semua, semoga murah rezeki"], ["Irrelevant", "Webinar loan rumah malam ni jam 9, RM50 sahaja, daftar sekarang"], ["Irrelevant", "Join channel kami https://t.me/x"], ["Irrelevant", "👍"], ["Irrelevant", "Cari ejen hartanah untuk join team kami, komisen tinggi"],
  ]) assert.equal(kind(text), want, text);
});
test("Malaysian shorthand is read, and nothing missing is made up", () => {
  const f = one("WTS DST Shah Alam Sek 7\nFH, Non Bumi\nLA 1650 sf BU 1.8k sqft\n4R3B, G&G, reno\nRM1.2mil nego BMV\nMV RM1.35mil\nSiti 019-222 3333");
  assert.deepEqual([f.category, f.area, f.state, f.tenure, f.bumi_status, f.land_sqft, f.built_up_sqft, f.bedrooms, f.bathrooms, f.asking_price, f.advertised_market_value, f.negotiable, f.agent_phone, f.renovation],
    ["Double Storey Terrace", "Shah Alam", "Selangor", "Freehold", "Non-Bumi Lot", "1650", "1800", "4", "3", "1200000", "1350000", "Yes", "019-222 3333", "Renovated"]);
  const g = one("DS Kajang RM650K LH");
  assert.deepEqual([g.category, g.storeys, g.tenure, g.asking_price], ["Double Storey Terrace", "2", "Leasehold", "650000"]);
  for (const k of ["bedrooms", "bathrooms", "built_up_sqft", "land_sqft", "bumi_status", "furnishing", "agent_phone", "advertised_market_value"]) assert.equal(g[k], undefined, k);
});
test("an advertisement with blank lines and rules is one property; a list is several", () => {
  const f = one("RUMAH TERES SETIA ALAM\n\n\n--------\nRM590k\n--------\n4 bilik 3 bilik air\n\n\nFreehold\nAminah 013-555 6666");
  assert.deepEqual([f.asking_price, f.bedrooms, f.tenure, f.agent_phone], ["590000", "4", "Freehold", "013-555 6666"]);
  assert.equal(readMessage("WTS list:\n1. Condo Sentul RM400k 3R2B\n2. Condo Kepong RM350k 3R2B\n3. Apartment Klang RM220k 3R2B").drafts.length, 3);
  assert.equal(readMessage("1. WTB condo Sentul budget 400k\n2. WTB teres Klang budget 500k").wanted.length, 2);
});
test("the requirement in the brief", () => {
  const c = readMessage("WTB Shah Alam atau Setia Alam double storey budget bawah RM650k freehold non bumi minimum 4 bilik prefer renovated.").wanted[0].criteria;
  const r = Object.fromEntries(c.reqs.map((x) => [x.key, x]));
  assert.deepEqual(r.location.value.map((g) => g[0]), ["shah alam", "setia alam"]);
  assert.deepEqual([r.price_max.value, r.storeys.value, r.tenure.value, r.bumi_status.value, r.bedrooms.value, r.renovation.level], [650000, 2, ["Freehold"], ["Non-Bumi Lot"], 4, "prefer"]);
});

const msg = (id, text, x = {}) => ({ id, type: "message", date: "2026-12-10T09:00:00", date_unixtime: "1796864400", from: "A", from_id: "user1", text, ...x });
const channel = { name: "Contoh Listing", type: "private_channel", id: 123, messages: [
  { id: 1, type: "service", action: "create_channel", text: "" }, msg(2, "WTS Condo Sentul RM400k 3R2B"), msg(3, ["WTB ", { type: "bold", text: "teres Klang" }, " budget 500k ", { type: "text_link", text: "PM", href: "https://wa.me/60123456789" }], { photo: "x.jpg" }),
  msg(4, "", { photo: "y.jpg" }), msg(5, "WTS Condo Kepong RM350k 3R2B", { forwarded_from: "Channel Lain" }), msg(6, "WTS Condo Cheras RM300k 3R2B", { date: "2020-01-01T00:00:00", date_unixtime: "1577808000" })] };
const all = { chats: { list: [channel, { name: "Mak", type: "personal_chat", id: 9, messages: [msg(1, "WTS Condo Sentul RM400k 3R2B")] }, { type: "saved_messages", id: 8, messages: [] }, { name: "Bot", type: "bot_chat", id: 7, messages: [] }] }, left_chats: { list: [{ name: "Lama", type: "public_supergroup", id: 55, messages: [msg(1, "hi")] }] } };
const go = () => Promise.resolve(true);

test("single and full exports; personal chats never appear", async () => {
  assert.deepEqual(readExport(channel).chats.map((c) => [c.id, c.name, c.messages.length, c.from, c.to]), [[123, "Contoh Listing", 5, "2020-01-01", "2026-12-10"]]);
  const f = readExport(all);
  assert.deepEqual([f.chats.map((c) => c.name), f.hidden], [["Contoh Listing", "Lama"], 3]);
  assert.equal(isTelegramExport([{ title: "x" }]), false);
  assert.throws(() => readExport({ a: 1 }), /not a Telegram Desktop export/);
});
test("captions, formatted text and hidden contact links", () => assert.equal(messageText(channel.messages[2]), "WTB teres Klang budget 500k PM https://wa.me/60123456789"));
test("a channel is read inside the dates, forwarded posts only when asked, and every message is counted", async () => {
  const [c] = readExport(channel).chats;
  const r = await readChat(c, { from: "2026-01-01", forwarded: false }, go);
  assert.deepEqual([r.messages, r.forwarded, r.kinds.WTS, r.kinds.WTB, r.kinds.Irrelevant], [4, 1, 1, 1, 1]);
  assert.equal(r.messages, r.forwarded + Object.values(r.kinds).reduce((a, b) => a + b, 0));
  assert.deepEqual([r.listings[0].fields.source_url, r.listings[0].fields.source_key, r.listings[0].fields.posted_on, r.listings[0].fields.source_channel], ["https://t.me/c/123/2", "u:https://t.me/c/123/2", "2026-12-10", "Contoh Listing"]);
  assert.equal((await readChat(c, { forwarded: true }, go)).listings.length, 3);
  assert.equal((await readChat(c, { forwarded: false, usernames: { 123: "contoh" } }, go)).listings[0].fields.source_url, "https://t.me/contoh/2");
  assert.equal(await readChat(c, { forwarded: true }, () => Promise.resolve(false)), null);
});
test("the same channel in two files counts each message once", () => {
  const [a] = readExport(channel).chats, [b] = readExport({ ...channel, messages: [msg(6, "edited"), msg(7, "new")] }).chats;
  assert.deepEqual(mergeChats([a], [b])[0].messages.map((m) => m.id), [2, 3, 4, 5, 6, 7]);
});
