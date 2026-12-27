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
