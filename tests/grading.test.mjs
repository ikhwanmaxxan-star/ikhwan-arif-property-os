import assert from "node:assert/strict";
import { test } from "node:test";
import { analyse, below, cheaperThanAds, explain, GRADE_ALL, gradeOf, inProject, nameOf, negotiate, outliers, pct, pickGrades, readRules, RULES, sortGrades, unitsOf } from "../src/lib/grading.ts";
import { dealRow } from "../src/lib/deal.ts";
import { planSearch, readHits } from "../src/lib/telegram-live.ts";

// Every advertisement and sale here is invented
const NOW = Date.UTC(2026, 11, 30), day = (n) => Math.floor(NOW / 1000) - n * 86400;
let n = 0;
const chat = (id) => ({ id, title: `Channel ${id}`, username: `channel_${id}`, group: false, linkable: true });
const ad = ({ price, name = "Residensi Contoh Indah", size = 850, beds = 3, agent = 1, ago = 3, extra = "", head = "FOR SALE", floor = "" }) => ({ id: ++n, date: day(ago), chat: chat(agent),
  text: `${head}\nApartment ${name}, Shah Alam\nHarga RM ${price.toLocaleString("en-US")}\n${size ? `Built-up ${size} sqft\n` : ""}${beds} bilik 2 bilik air\nFreehold\n${floor ? `Tingkat ${floor}\n` : ""}${extra}\nEjen ${agent} 012-${String(3000000 + agent)}` });
const plan = { ...planSearch(""), names: [] };
const read = (...m) => { const r = readHits(m, { ...plan, intent: { ...plan.intent, terms: [], filters: {} }, places: [] }); return [...r.good, ...r.check]; };
const sale = (price, dated = "2026-08-01", o = {}) => ({ scheme: "Residensi Contoh Indah", road: null, category: "Condominium", tenure: "Freehold", land_sqft: null, built_up_sqft: 850, price, dated, source_name: "NAPIC", source_url: null, adjusted: price, scope: "Project", basis: "Built-up", project: "contohindah", ...o });
const sales = (value, count = 6) => Array.from({ length: count }, (_, i) => sale(value + (i - (count - 1) / 2) * 2000));
const rivals = (prices) => prices.map((price, i) => ad({ price, agent: 10 + i }));
const run = (subject, others, market, rules) => { const pool = read(subject, ...others), h = pool.find((x) => x.date === subject.date && x.url.endsWith(`/${subject.id}`)); return { h, pool, a: analyse(h, { asks: [], ...market }, pool, unitsOf(pool), rules, NOW) }; };

test("grading: the two discounts follow the formulas and are not rounded", () => {
  assert.equal(below(400000, 325000), 18.75);
  assert.equal(below(390000, 325000), 16.666666666666668);
  assert.equal(pct(16.666666666666668), "16.66%"); // never shown better than it is
  assert.equal(pct(14.999), "14.99%");
});

test("grading: A, B and C at their exact limits", () => {
  const g = (s, a, c = "High") => gradeOf(s, a, c, RULES);
  assert.equal(g(15, 10), "A"); assert.equal(g(14.99, 10), "B"); assert.equal(g(15, 9.99), "B");
  assert.equal(g(5, 3), "B"); assert.equal(g(4.99, 30), "C"); assert.equal(g(30, 2.99), "C"); assert.equal(g(-5, -5), "C");
  assert.equal(g(30, 30, "Medium"), "A"); assert.equal(g(30, 30, "Low"), "U"); assert.equal(g(null, 30), "U"); assert.equal(g(30, null), "U");
  assert.equal(gradeOf(12, 6, "High", { ...RULES, aSale: 12, aAsk: 6 }), "A");
});

test("grading: a cheap flat with enough sales and ads is an A with high confidence", () => {
  const { a, h } = run(ad({ price: 325000 }), rivals([370000, 375000, 380000, 385000, 390000, 390000 + 1000, 395000, 400000, 405000, 410000]), { sales: sales(400000) });
  assert.equal(a.grade, "A"); assert.equal(a.confidence, "High"); assert.equal(a.sale.value, 400000); assert.equal(a.sale.discount, 18.75); assert.equal(a.sale.gap, 75000);
  assert.equal(a.ask.n, 10); assert.equal(a.ask.median, 390500); assert.equal(a.ask.low, 370000); assert.equal(a.ask.rank, 1); assert.equal(a.cheapest, true);
  assert.deepEqual(a.labels, ["High priority", "Below market value", "Potential investment"]);
  const t = explain(h, a, RULES, null, NOW);
  assert.match(t.summary[0], /RM325,000, iaitu 18\.75% lebih rendah daripada anggaran nilai berdasarkan transaksi dan 16\.77% lebih rendah/);
  assert.match(t.summary.join(" "), /paling murah antara 11 unit/);
  assert.ok(t.risks.some((r) => /cuma dari Telegram/.test(r)));
});

test("grading: too little data stays ungraded and says what is missing", () => {
  const few = run(ad({ price: 325000 }), rivals([380000, 390000]), { sales: sales(400000, 2) }).a;
  assert.equal(few.grade, "U"); assert.equal(few.confidence, "Low");
  assert.match(few.missing.join("; "), /Only 2 completed sales.*3 needed.*Only 2 competing ads in 90 days, 5 needed/);
  assert.ok(few.sale.value > 0, "what was found is still shown");
  const none = run(ad({ price: 325000 }), rivals([380000, 382000, 384000, 386000, 388000]), { sales: [] }).a;
  assert.equal(none.sale, null); assert.equal(none.grade, "U"); assert.equal(none.ask.n, 5);
  assert.match(none.missing[0], /No completed sales/);
  // Asking prices never stand in for sales
  assert.ok(!explain(read(ad({ price: 325000 }))[0], none).summary[0].includes("transaksi"));
  const area = run(ad({ price: 325000 }), rivals([380000, 382000, 384000, 386000, 388000]), { sales: sales(400000).map((s) => ({ ...s, scope: "Area", project: null })) }).a;
  assert.equal(area.grade, "U"); assert.match(area.missing.join(), /same area, not the same development/);
  const noSize = run(ad({ price: 325000, size: 0 }), rivals([380000, 382000, 384000, 386000, 388000]), { sales: sales(400000).map((s) => ({ ...s, basis: "None" })) }).a;
  assert.equal(noSize.grade, "U"); assert.match(noSize.missing.join(), /size is not stated/);
});

test("grading: sales of the last 12 months, or 24 when they are too few", () => {
  const old = [sale(500000, "2025-03-01"), sale(502000, "2025-04-01"), sale(498000, "2025-05-01")], others = rivals([380000, 382000, 384000, 386000, 388000]);
  const recent = run(ad({ price: 325000 }), others, { sales: [...sales(400000), ...old] }).a;
  assert.equal(recent.sale.months, 12); assert.equal(recent.sale.value, 400000); assert.ok(recent.sale.trend < -15);
  const wide = run(ad({ price: 325000 }), others, { sales: [...sales(400000, 2), ...old] }).a;
  assert.equal(wide.sale.months, 24); assert.equal(wide.sale.n, 5);
});

test("grading: the same home advertised twice counts once", () => {
  const twin = ad({ price: 380000, agent: 10 }), again = ad({ price: 380000, agent: 11 }), repost = { ...twin, id: ++n, chat: chat(99), date: day(1) }, self = ad({ price: 325000, agent: 5 });
  const { a } = run(ad({ price: 325000 }), [twin, again, repost, self, ...[384000, 386000].map((price, i) => ad({ price, agent: 20 + i }))], { sales: sales(400000), asks: [sale(384000, "2026-12-01", { source_name: "Portal Uji" }), sale(399000, "2026-12-01", { source_name: "Portal Uji" })] });
  assert.equal(a.ask.n, 4); assert.equal(a.ask.repeats, 4);
  assert.deepEqual(a.ask.sources.map((s) => [s.name, s.n]), [["Telegram", 3], ["Portal Uji", 1]]);
});

test("grading: rent, auction, new project, sold, old, teaser and other homes are not competitors", () => {
  const others = [ad({ price: 380000, agent: 10 }), ad({ price: 200000, head: "LELONG\nReserved price", agent: 11 }), ad({ price: 390000, head: "**SOLD**", agent: 12 }), ad({ price: 391000, ago: 120, agent: 13 }), ad({ price: 392000, name: "Residensi Lain Sama", agent: 14 }),
    ad({ price: 393000, size: 1200, agent: 15 }), ad({ price: 394000, beds: 2, agent: 16 }), { id: ++n, date: day(2), chat: chat(17), text: "FOR RENT\nApartment Residensi Contoh Indah, Shah Alam\nRM 1,500 sebulan\n850 sqft\n3 bilik" },
    { id: ++n, date: day(2), chat: chat(18), text: "FOR SALE\nApartment Residensi Contoh Indah, Shah Alam\nFrom RM 250,000\nBuilt-up 850 sqft\n3 bilik\nFreehold" }, ad({ price: 395000, extra: "Leasehold", agent: 19 })];
  const { a } = run(ad({ price: 325000 }), others, { sales: sales(400000) });
  assert.deepEqual(a.ads.map((x) => x.price).filter((p) => p !== 395000), [380000]);
});

test("grading: a price that cannot be right is flagged before the average", () => {
  const r = outliers([380, 385, 390, 395, 400, 120, 1500], (x) => x);
  assert.deepEqual(r.flagged, [120, 1500]);
  const { a } = run(ad({ price: 325000 }), rivals([380000, 382000, 384000, 386000, 388000, 60000]), { sales: [...sales(400000), sale(90000)] });
  assert.equal(a.sale.flagged, 1); assert.equal(a.sale.n, 6); assert.equal(a.ask.flagged, 1); assert.equal(a.ask.low, 380000); assert.equal(a.cheapest, true);
  assert.deepEqual(outliers([1, 100], (x) => x).flagged, []);
});

test("grading: auctions, new projects and starting prices are never graded themselves", () => {
  const others = rivals([380000, 382000, 384000, 386000, 388000]);
  const bid = run(ad({ price: 200000, head: "LELONG\nReserve price" }), others, { sales: sales(400000) });
  assert.equal(bid.h.kind, "Auction"); assert.equal(bid.a.grade, "U"); assert.match(bid.a.missing.join(), /auction/); assert.match(explain(bid.h, bid.a).summary.join(" "), /Unit lelong tidak digredkan/);
  const from = run({ id: ++n, date: day(2), chat: chat(1), text: "FOR SALE\nApartment Residensi Contoh Indah, Shah Alam\nBermula dari RM 250,000\nBuilt-up 850 sqft\n3 bilik\nFreehold" }, others, { sales: sales(400000) });
  assert.equal(from.h.more.teaser, true); assert.equal(from.a.grade, "U");
});

test("grading: an ad is followed through its price changes", () => {
  const text = (p) => ad({ price: p, agent: 7, floor: "4" }).text, posts = [[360000, 40], [350000, 20], [325000, 2]].map(([p, ago]) => ({ id: ++n, date: day(ago), chat: chat(7), text: text(p) }));
  const hits = read(...posts), u = unitsOf(hits), units = new Set(hits.map((h) => u.get(h.key)));
  assert.equal(units.size, 1);
  const [unit] = units;
  assert.equal(unit.hit.price, 325000); assert.deepEqual(unit.earlier.map((e) => e.price), [360000, 350000]);
  const { a } = run(posts[2], [posts[0], posts[1], ...rivals([380000])], { sales: sales(400000) });
  assert.equal(a.ask.n, 1, "its own older price is not a competitor");
  // Two prices on one day are two homes
  const same = read({ id: ++n, date: day(2), chat: chat(8), text: text(300000) }, { id: ++n, date: day(2) + 60, chat: chat(8), text: text(310000) });
  assert.equal(new Set([...unitsOf(same).values()].map((x) => x.key)).size, 2);
  const row = dealRow(unit.hit, a, unit);
  assert.equal(row.earlier.length, 2); assert.ok(!JSON.stringify(row).includes("3000007"), "no phone number is kept"); assert.ok(!JSON.stringify(row).includes("bilik air"), "no advertisement text is kept");
});

test("grading: development names", () => {
  const h = (title, area = "Shah Alam", project_name = null) => ({ title, ask: { title, area, city: null, state: "Selangor", project_name } });
  assert.equal(nameOf(h("Tmn Sri Muda, Shah Alam")), "serimuda");
  assert.equal(nameOf(h("Shah Alam, Vista Contoh Condo 3 bilik")), "vistacontoh");
  assert.equal(nameOf(h("Double storey terrace Shah Alam")), "");
  assert.equal(nameOf(h("Apartment freehold cantik murah", "Shah Alam", "Sri Rakyat Apartment")), "serirakyat");
  assert.ok(inProject(h("Sri Rakyat Apartment, Bukit Jalil", "Bukit Jalil"), "serirakyat"));
  assert.ok(!inProject(h("Taman Contohan Melati Utama"), "contohanmelati"));
  assert.ok(!inProject(h("Sri Rama Apartment"), "serirakyat"));
});

test("grading: the negotiation figures", () => {
  const x = negotiate(360000, 400000, 390000);
  assert.equal(x.maxA, 340000); assert.equal(x.less, 20000);
  assert.deepEqual(x.targets.map((t) => t.price), [360000, 340000, 320000, 300000]); assert.deepEqual(x.targets.map((t) => t.less), [0, 20000, 40000, 60000]);
  assert.equal(negotiate(360000, 400000, 370000).maxA, 333000); assert.equal(negotiate(300000, 400000, 390000).less, 0); assert.equal(negotiate(300000, null, 390000).maxA, null);
});

test("grading: limits from the settings, and unusable ones ignored", () => {
  assert.equal(readRules({ aSale: 20 }).aSale, 20); assert.equal(readRules({ aSale: "x" }).aSale, 15); assert.deepEqual(readRules({ aSale: 1 }), RULES); assert.deepEqual(readRules(null), RULES);
});

test("grading: filters and order", () => {
  const mk = (grade, sale, ask, price, o = {}) => ({ hit: { price, date: day(o.ago ?? 1) }, a: { grade, confidence: o.c ?? "High", sale: sale === null ? null : { discount: sale, gap: sale * 1000 }, ask: ask === null ? null : { discount: ask, average: 400000 }, cheapest: !!o.cheap, psf: price / 850 }, track: o.track });
  const rows = [mk("U", null, null, 1), mk("C", -2, -3, 420000), mk("B", 8, 5, 370000, { track: { drops: 1 } }), mk("A", 16, 11, 330000, { ago: 30 }), mk("A", 22, 15, 310000, { cheap: true })];
  assert.deepEqual(sortGrades(rows, "best").map((r) => r.a.sale?.discount), [22, 16, 8, -2, undefined]);
  assert.deepEqual(sortGrades(rows, "new")[4].hit.price, 330000);
  const count = (p) => pickGrades(rows, { ...GRADE_ALL, ...p }, RULES, NOW).length;
  assert.deepEqual([count({}), count({ grade: "A" }), count({ grade: "U" }), count({ bmv: 10 }), count({ dropped: true }), count({ fresh: true }), count({ cheapest: true }), count({ max: 350000 })], [5, 2, 1, 2, 1, 1, 1, 3]);
});

const post = (text) => read({ id: ++n, date: day(2), chat: chat(50), text })[0];
test("grading: a price cut on top is neither the name nor a starting price", () => {
  const body = "Apartment Contoh Jati, Setiawangsa\n850 sqft\n3 bilik 2 bilik air\nEjen 012-3000050";
  for (const [top, price] of [["PRICE REDUCED FROM RM330K TO RM320K", 320000], ["Turun harga 470k ke 425k", 425000], ["Turun harga dari RM 200,000 kepada RM 180,000", 180000], ["PRICE REDUCED FROM RM169K TO RM160K NEGO", 160000]]) {
    const h = post(`${top}\n${body}`);
    assert.equal(h.price, price, top); assert.equal(h.more.teaser, false, top); assert.equal(nameOf(h), "contohjati", top);
  }
  for (const top of ["LISTING BARU", "AVAILABLE", "WTS (For Sale)", "DAH RENO LAWA", "Turun harga RM 180000"]) assert.equal(nameOf(post(`${top}\n${body}\nHarga RM 180,000`)), "contohjati", top);
  assert.equal(post(`${body}\nHarga dari RM 300,000`).more.teaser, true, "a real starting price is still one");
});

test("grading: one development has one name, however the heading is written", () => {
  const name = (title, area = "Setiawangsa", category = "Apartment") => nameOf({ title, ask: { project_name: null, area, city: null, state: "Kuala Lumpur", category, storeys: null } });
  for (const t of ["MENARA CONTOH JATI TAMAN SETIAWANGSA , KL", "Pangsapuri Menara Contoh Jati, Setiawangsa KL", "Menara Contoh Jati Apartment"]) assert.equal(name(t), "menaracontohjati", t);
  assert.equal(name("Flat (Low Cost) Kelumpuk Contoh, Setiawangsa"), "kelumpukcontoh");
  assert.equal(name("Condominium (Strata Title) Sri Contoh Condominium, Seksyen 10, Wangsa Maju, Kuala Lumpur", "Wangsa Maju"), "sericontoh");
  assert.equal(name("No. B-37-03, Tingkat 37, Tower B, Residensi Contohria (The Lembah), No. 12, Jalan Taman Setiawangsa"), "contohria");
  assert.equal(name("Flat Wangsa Maju Seksyen 10, Bandar Baru Wangsa Maju, Setapak, Kuala Lumpur", "Wangsa Maju", "Flat"), "bandarbaruwangsamajuseksyen10");
  assert.equal(name("Listing Available"), "");
});

test("grading: a home in the next neighbourhood is graded, one with no known place is not", () => {
  const others = rivals([380000, 385000, 390000, 395000, 400000]), subject = ad({ price: 325000 }), pool = read(subject, ...others), h = pool.find((x) => x.url.endsWith(`/${subject.id}`));
  const g = (missing, market) => analyse({ ...h, missing: [missing] }, { asks: [], ...market }, pool, unitsOf(pool), RULES, NOW);
  assert.equal(g("This one is in Shah Alam. The place you want is only mentioned", { sales: sales(400000) }).grade, "A");
  assert.equal(g("Place is only mentioned, it may be nearby", { sales: sales(400000) }).grade, "A", "the development itself was found");
  const lost = g("Place is only mentioned, it may be nearby", { sales: [] });
  assert.equal(lost.grade, "U"); assert.match(lost.missing.join(), /may be somewhere else/);
});

test("grading: a block without a stated type still compares with its own block", () => {
  const h = post("Pangsapuri PPR Contoh Semarak, Setapak, Kuala Lumpur\nHarga RM 200,000\n650 sqft\n3 bilik\nEjen 012-3000050");
  assert.equal(h.ask.category !== null, true);
});

test("grading: without sales a cheap home is marked against other ads, and never graded", () => {
  const six = [370000, 380000, 385000, 390000, 395000, 400000], no = { sales: [] };
  const cheap = run(ad({ price: 325000 }), rivals(six), no), mark = cheaperThanAds(cheap.h, cheap.a);
  assert.equal(cheap.a.grade, "U"); assert.equal(mark.n, 6); assert.equal(mark.pct, below(387500, 325000));
  const of = (subject, others, market = no, rules) => { const r = run(subject, others, market, rules); return cheaperThanAds(r.h, r.a, rules); };
  assert.equal(of(ad({ price: 325000 }), rivals(six.slice(0, 2))), null, "two ads are too few");
  assert.equal(of(ad({ price: 384000 }), rivals(six)), null, "about the same price");
  assert.equal(of(ad({ price: 325000, head: "LELONG\nReserve price" }), rivals(six)), null, "an auction");
  assert.equal(of(ad({ price: 325000 }), rivals(six), { sales: sales(300000, 2) }), null, "dearer than the sales that were found");
  assert.equal(of(ad({ price: 325000 }), rivals(six), { sales: sales(400000) }), null, "it has a grade");
  const other = run(ad({ price: 390500 }), rivals(six), no), rows = [other, cheap].map(({ h, a }) => ({ hit: h, a }));
  assert.equal(sortGrades(rows, "best")[0].hit.price, 325000);
  assert.equal(pickGrades(rows, { ...GRADE_ALL, cheaper: true }, RULES, NOW).length, 1);
});
