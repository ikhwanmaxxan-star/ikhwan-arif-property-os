import test from "node:test";
import assert from "node:assert/strict";
import { unzipSync, strFromU8 } from "fflate";
import { emptyFilters, matches, ownerLead, websiteCost } from "../src/lib/assistant/owner-leads.ts";
import { ownerWorkbook } from "../src/lib/assistant/owner-excel.ts";

const day = "2026-12-28";
const chat = { id: "x", created_at: "2026-12-27T16:00:00Z", ad_id: "page", name: "Tina", phone: "60123456789",
  stage: "Genuine", note: "Taman Midah, Cheras", handler: "Human", facts: {} };
const lead = ownerLead(chat, "2026-12-28T07:00:00Z");
const match = f => matches(lead, { ...emptyFilters, ...f }, day);
test("local dates, phone formats, area, source and stages can be combined", () => {
  assert.equal(lead.day, day);
  assert.ok(match({ from: day, to: day, search: "012-345", area: "CHERAS", stage: "qualified", source: "Website", due: "today" }));
  assert.ok(match({ search: "tin" }));
  assert.equal(match({ to: "2026-12-27" }), false);
  assert.equal(match({ due: "late" }), false);
  assert.equal(match({ stage: "Raw" }), false);
  assert.equal(match({ source: "Manual" }), false);
  assert.equal(ownerLead({ ...chat, handler: "Opted Out" }, null).optedOut, true);
});
test("spend applies to first-time website records in the selected window only", () => {
  const data = [lead, {...lead, source: "Manual"}, {...lead, source: "WhatsApp"}, {...lead, day: "2026-12-26"},
    {...lead, stage: "Raw"}, {...lead, stage: "Closed / Booked"}];
  assert.deepEqual(websiteCost(data, day, day, "48.00"), {count: 3, good: 2, perLead: 16, perGenuine: 24});
  for (const amount of ["", "-5", "25.456", "NaN"]) assert.equal(websiteCost(data, day, day, amount).perLead, null);
  assert.equal(websiteCost([], day, day, "5").perGenuine, null);
  assert.equal(websiteCost(data, day, day, "0").perLead, 0);
});
test("XLSX keeps phone and untrusted cells as text and uses local time", () => {
  const workbook = ownerWorkbook([{...lead, name: "=2+3", area: "A & B <C>"}]);
  const sheet = strFromU8(unzipSync(workbook)["xl/worksheets/sheet1.xml"]);
  assert.match(sheet, /A &amp; B &lt;C&gt;/);
  assert.match(sheet, /2026-12-28 00:00/);
  assert.match(sheet, /60123456789/);
  assert.match(sheet, /=2\+3/);
  assert.doesNotMatch(sheet, /<f[ >]/);
});

import { sellerNote, salePlans, readSellerNote } from "../src/lib/assistant/seller-intent.ts";
test("seller choices indicate priority without changing CRM qualification", () => {
  for (const {label, priority} of salePlans) {
    const note = sellerNote(chat.note, "Pemilik", label, "harga");
    const r = ownerLead({...chat, stage: "Raw", note}, null);
    assert.deepEqual([r.area, r.role, r.timeline, r.priority, r.creative], [chat.note, "Pemilik", label, priority, "harga"]);
    assert.ok(matches(r, {...emptyFilters, role:"Pemilik", creative:"harga", priority}, day));
    assert.ok(!matches(r, {...emptyFilters, stage:"qualified"}, day));
    assert.equal(matches(r, {...emptyFilters, creative:"masa"}, day), false);
    const xml = strFromU8(unzipSync(ownerWorkbook([r]))["xl/worksheets/sheet1.xml"]);
    assert.ok(xml.includes(label) && xml.includes(priority) && xml.includes('A1:L2'));
  }
});
test("legacy notes and returning leads preserve locations and use the latest appended choices", () => {
  assert.equal(lead.priority, "");
  assert.equal(sellerNote("KL", "Agent", "1–3 bulan", "video"), null);
  assert.equal(sellerNote("KL", "Pemilik", "", ""), null);
  const a = sellerNote("KL", "Pemilik", "1–3 bulan", "unexpected");
  assert.equal(readSellerNote(a).creative, "");
  const b = sellerNote("Cheras", "Wakil diberi kuasa", "Secepat mungkin", "masa");
  const updated = readSellerNote(["Old note", a, b].join("\n"));
  assert.deepEqual(updated, {area:"Old note · KL · Cheras", role:"Wakil diberi kuasa", timeline:"Secepat mungkin", priority:"Hot", creative:"masa"});
});
