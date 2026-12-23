import test from "node:test";
import assert from "node:assert/strict";
import { money, totals, daysToSell, daysText, readRM, videoEmbed, waLink, caption, day } from "../src/lib/calc.ts";

const p = (o = {}) => ({ no: 1, name: "Teres Bangi", area: "Bangi", status: "Reno", deal_price: 200000, target_price: null, sale_price: null, spent: 50000, deal_date: "2026-01-01", listed_date: null, sold_date: null, ...o });
const sold = (o = {}) => p({ status: "Terjual", sale_price: 320000, listed_date: "2026-04-01", sold_date: "2026-04-24", ...o });

test("a sold project uses its sale price", () => {
  assert.deepEqual(money(sold({ target_price: 999999 })), { capital: 250000, price: 320000, profit: 70000, roi: 28, estimate: false });
});
test("an unsold project uses the target price and is an estimate", () => {
  assert.deepEqual(money(p({ target_price: 300000 })), { capital: 250000, price: 300000, profit: 50000, roi: 20, estimate: true });
});
test("no price yet: no profit, not zero", () => {
  const m = money(p());
  assert.equal(m.profit, null); assert.equal(m.roi, null);
});
test("a loss is negative, and zero capital has no ROI", () => {
  assert.equal(money(sold({ sale_price: 200000 })).roi, -20);
  assert.equal(money(sold({ deal_price: 0, spent: 0 })).roi, null);
});
test("sen are not lost to rounding error", () => {
  assert.equal(money(sold({ deal_price: 0.1, spent: 0.2, sale_price: 0.3 })).profit, 0);
});
test("totals keep estimates out of earned profit", () => {
  const t = totals([sold(), sold({ deal_price: 100000, spent: 0, sale_price: 110000, sold_date: "2026-04-01" }), p({ target_price: 900000 })]);
  assert.equal(t.active, 250000); assert.equal(t.profit, 80000); assert.equal(t.days, 12);
  assert.equal(t.roi.toFixed(2), "22.86");
  assert.deepEqual(totals([]), { active: 0, profit: 0, roi: null, days: null, sold: 0, open: 0 });
});
test("days to sell", () => {
  assert.equal(daysToSell(sold()), 23);
  assert.equal(daysToSell(sold(), "deal"), 113);
  assert.equal(daysToSell(sold({ listed_date: null })), 113);
  assert.equal(daysToSell(sold({ sold_date: "2026-04-01" })), 0);
  assert.equal(daysToSell(sold({ listed_date: null, deal_date: null })), null);
  assert.equal(daysToSell(p({ sold_date: "2026-04-01" })), null);
  assert.equal(daysText(0), "Hari yang sama"); assert.equal(daysText(23), "23 hari");
});
test("typed amounts", () => {
  assert.equal(readRM("RM 12,500.50"), 12500.5); assert.equal(readRM("1200"), 1200);
  for (const bad of ["", "abc", "-5", "1.234", "12k"]) assert.equal(readRM(bad), null, bad);
});
test("video links", () => {
  assert.equal(videoEmbed("https://youtu.be/dQw4w9WgXcQ?si=x"), "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
  assert.equal(videoEmbed("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=3"), "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
  assert.equal(videoEmbed("https://youtube.com/shorts/dQw4w9WgXcQ"), "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
  assert.equal(videoEmbed("https://drive.google.com/file/d/1AbC_d-9/view?usp=sharing"), "https://drive.google.com/file/d/1AbC_d-9/preview");
  assert.equal(videoEmbed("https://www.tiktok.com/@a/video/1"), null);
  assert.equal(videoEmbed("https://evil.com/youtube.com/watch?v=dQw4w9WgXcQ"), null);
  assert.equal(videoEmbed("not a link"), null);
});
test("whatsapp links and dates", () => {
  assert.equal(waLink("012-345 6789"), "https://wa.me/60123456789"); assert.equal(waLink("+60 12-345 6789"), "https://wa.me/60123456789");
  assert.equal(waLink("abc"), null);
  assert.equal(day("2026-04-01"), "1 Apr 2026"); assert.equal(day(null), "–");
});
test("the caption never claims a sale that has not happened, and never shows cost or profit", () => {
  const s = { company: "Al-Arf Sdn. Bhd.", phone: "012-345 6789", handle: null };
  const c = caption(sold(), s, 23, false);
  assert.match(c, /TERJUAL/); assert.match(c, /23 hari/); assert.doesNotMatch(c, /320|250|70,000/);
  assert.match(caption(sold(), s, 23, true), /RM320,000/);
  assert.match(caption(sold(), s, 0, false), /hari yang sama/);
  assert.doesNotMatch(caption(p(), s, null, true), /terjual/i);
});
