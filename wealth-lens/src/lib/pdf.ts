import type { jsPDF } from "jspdf";
import { init, type EChartsType } from "echarts/core";
import { base, lineSeries, SERIES, thin, TOKENS, yAxis, type EChartsOption, type Line } from "@/components/chart";
import { DOWN, goalResult } from "@/components/goals";
import type { Library } from "./db";
import { assetName, category, DEMO_NOTE, DISCLAIMER, failText, freqName, mismatches, riskName, shariahName, SHORT_RISK, strategyName, TERMS } from "./copy";
import { addMonths, finalValue, project, requiredMonthly, yearsBetween, type Series } from "./finance";
import { compact, date, money, num, pct, signedMoney, today } from "./format";
import { afterCharge, metrics } from "./metrics";
import type { Session, Settings, SimRow } from "./store";

const NAVY = "#0b1220", INK = "#0b1220", DIM = "#526177", LINE = "#dfe5ed", GOLD = "#d4af73", GREEN = "#047857", RED = "#be3a34", PALE = "#f4f6f9";
const W = 210, H = 297, M = 16, CW = W - 2 * M;
/** The built-in PDF fonts cover Western European letters only. */
const clean = (s: string) => s.replace(/[−–—]/g, "-").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/…/g, "...").replace(/[^\x20-\x7e\xa0-\xff]/g, "?");

function picture(lines: Line[], w: number, h: number, lang: Settings["lang"], format: (v: number) => string): string {
  const el = document.createElement("div"); el.style.cssText = `position:fixed;left:-9999px;top:0;width:${w}px;height:${h}px`; document.body.append(el);
  let c: EChartsType | null = null;
  try {
    c = init(el, undefined, { renderer: "canvas", width: w, height: h }); const b = base("light", lang);
    c.setOption({ ...b, animation: false, tooltip: undefined, textStyle: { ...(b.textStyle as object), fontFamily: "Helvetica, Arial, sans-serif" }, yAxis: yAxis("light", format, { min: 0 }), series: lines.map((l) => lineSeries({ ...l, data: thin(l.data, 700) }, "light")) } as EChartsOption);
    return c.getDataURL({ pixelRatio: 2, backgroundColor: "#ffffff" });
  } finally { c?.dispose(); el.remove(); }
}

export type ReportInput = { settings: Settings; session: Session; rows: SimRow[]; window: { start: string; end: string; first: string; last: string }; series: (id: string) => Series; sources: Library["sources"]; demo: boolean; goalName: string };

export async function buildReport(o: ReportInput): Promise<Blob> {
  const { jsPDF, GState } = await import("jspdf");
  const { settings: { lang, consultant: me, compliance }, session: s, rows, window: w, demo } = o, L = (ms: string, en: string) => (lang === "ms" ? ms : en);
  const d: jsPDF = new jsPDF({ unit: "mm", format: "a4", compress: true }), t = TOKENS.light, color = (id: string) => SERIES.light[s.slots[id] ?? 0], ok = rows.filter((r) => r.sim.ok), main = ok.find((r) => r.fund.id === s.focus) ?? ok[0], sim = main?.sim.ok ? main.sim : null;
  d.setProperties({ title: "Wealth Lens", subject: demo ? "DEMO" : "", creator: "Wealth Lens" }); d.setLanguage(lang);
  let y = 0;
  const font = (size: number, bold = false, c = INK) => { d.setFont("helvetica", bold ? "bold" : "normal"); d.setFontSize(size); d.setTextColor(c); };
  const text = (v: string, x: number, yy: number, align: "left" | "right" | "center" = "left") => d.text(clean(v), x, yy, { align });
  const para = (v: string, x: number, width: number, size: number, c = DIM, bold = false) => { font(size, bold, c); const l = d.splitTextToSize(clean(v), width) as string[], lh = size * 0.47; for (const q of l) { need(lh); font(size, bold, c); d.text(q, x, y); y += lh; } };
  const page = () => { d.addPage(); d.setFillColor(NAVY); d.rect(0, 0, W, 3, "F"); font(8.5, true, INK); text("Wealth Lens", M, 13); font(8.5, false, DIM); text(date(today(), lang), W - M, 13, "right"); y = 25; };
  const need = (h: number) => { if (y + h > H - 27) page(); };
  const title = (v: string, note?: string) => { need(24); font(15, true); text(v, M, y); y += 6.5; if (note) { para(note, M, CW, 9); y += 1.5; } else y += 1; };
  const image = (lines: Line[], h: number) => { need(h + 10); d.addImage(picture(lines, 1000, (1000 * h) / CW, lang, (v) => compact(v)), "PNG", M, y, CW, h, undefined, "FAST"); y += h + 4; let x = M; for (const l of lines) { font(8, false, DIM); const wd = d.getTextWidth(clean(l.name)) + 12; if (x + wd > W - M) { x = M; y += 4.5; } d.setDrawColor(l.color); d.setLineWidth(0.8); d.setLineDashPattern(l.dashed ? [1.4, 1] : [], 0); d.line(x, y - 1, x + 5, y - 1); d.setLineDashPattern([], 0); text(l.name, x + 6.5, y); x += wd; } y += 13; };
  const table = (head: string[], body: string[][], first = 46) => {
    const cw = (CW - first) / (head.length - 1), x = (i: number) => (i ? M + first + cw * i : M + 2);
    const row = (cells: string[], bold: boolean, fill?: string) => { const size = head.length > 5 ? 7.6 : 8.6; font(size, bold); const l = cells.map((c, i) => d.splitTextToSize(clean(c), (i ? cw : first) - 3) as string[]), h = Math.max(...l.map((q) => q.length)) * 3.7 + 3.2; if (y + h > H - 27) page(); if (fill) { d.setFillColor(fill); d.rect(M, y, CW, h, "F"); } l.forEach((q, i) => q.forEach((v, k) => { const c = cells[i]; font(size, bold || !i, !i || bold ? INK : /^[−]/.test(c) ? RED : /^\+/.test(c) ? GREEN : INK); d.text(v, x(i) - (i ? 2 : 0), y + 4.7 + k * 3.7, { align: i ? "right" : "left" }); })); y += h; d.setDrawColor(LINE); d.setLineWidth(0.2); d.line(M, y, W - M, y); };
    row(head, true, PALE); for (const b of body) row(b, false); y += 12;
  };

  // Cover band
  d.setFillColor(NAVY); d.rect(0, 0, W, 72, "F"); d.setDrawColor(GOLD); d.setLineWidth(0.7); d.circle(M + 6, 20, 5.4, "S"); d.setDrawColor("#10b981"); d.setLineWidth(1); d.lines([[2.6, -2.2], [1.9, 1.5], [3.8, -4.1]], M + 1.9, 22.2);
  font(14, true, "#ffffff"); text("Wealth Lens", M + 15, 19.5); font(8.5, false, "#a3b1c6"); text("Investment Performance & Wealth Intelligence", M + 15, 24.5);
  font(23, true, "#ffffff"); text(L("Laporan Ilustrasi Pelaburan", "Investment Illustration Report"), M, 46); font(10.5, false, "#e2e8f0"); text(s.client.trim() ? L(`Disediakan untuk ${s.client.trim()}`, `Prepared for ${s.client.trim()}`) : L("Disediakan untuk sesi perundingan", "Prepared for a consultation"), M, 54); text(date(today(), lang), M, 60);
  let px = W - M; if (me.photo) { try { d.addImage(me.photo, W - M - 18, 42, 18, 18); px -= 22; } catch { /* An unreadable photo is left out. */ } }
  font(10.5, true, "#ffffff"); text(me.name, px, 47, "right"); font(8.5, false, "#a3b1c6"); [me.designation, me.agency, me.regNo && `FIMM ${me.regNo}`, me.phone].filter(Boolean).forEach((v, i) => text(v as string, px, 52 + i * 4.4, "right"));
  if (demo) { d.setFillColor(GOLD); d.rect(0, 72, W, 9, "F"); font(9, true, NAVY); text(L("DEMO: semua dana dan angka prestasi adalah rekaan", "DEMO: all funds and performance figures are fictional"), W / 2, 77.8, "center"); }
  y = demo ? 92 : 84;

  if (sim && main) {
    font(9, false, DIM); text(L(`Simulasi sejarah, ${main.fund.name}, ${date(sim.start, lang)} hingga ${date(sim.end, lang)}`, `Historical simulation, ${main.fund.name}, ${date(sim.start, lang)} to ${date(sim.end, lang)}`), M, y); y += 13; font(33, true); text(money(sim.value), M, y); y += 7; font(11, true, sim.profit < 0 ? RED : GREEN); text(`${signedMoney(sim.profit)} (${pct(sim.absolute)})`, M, y); font(10, false, DIM); text(L(`daripada modal ${money(sim.paid)}`, `on ${money(sim.paid)} paid in`), M + d.getTextWidth(clean(`${signedMoney(sim.profit)} (${pct(sim.absolute)})`)) + 9, y); y += 7;
    image([...ok.map((r) => ({ id: r.fund.id, name: r.fund.name, color: color(r.fund.id), area: r === main, data: r.sim.ok ? r.sim.points.map((p) => [p.d, p.value] as [string, number]) : [] })), { id: "paid", name: L("Modal dicarum", "Capital paid in"), color: t.muted, dashed: true, step: true, data: sim.points.map((p) => [p.d, p.paid] as [string, number]) }], rows.length > 3 ? 50 : 58);
  } else { title(L("Simulasi tidak tersedia", "Simulation unavailable")); for (const r of rows) if (!r.sim.ok) para(`${r.fund.name}: ${failText(r.sim, lang)}`, M, CW, 9.5); y += 5; }

  title(L("Andaian pelaburan", "Investment assumptions"));
  table([L("Perkara", "Item"), L("Nilai", "Value")], [
    [L("Strategi", "Strategy"), strategyName(s.strategy, lang)], ...(s.strategy !== "dca" ? [[L("Pelaburan awal", "Initial investment"), money(s.initial)]] : []), ...(s.strategy !== "lump" ? [[L("Pelaburan berkala", "Regular investment"), `${money(s.recurring)} · ${freqName(s.freq, lang)}${s.stepUp ? ` · ${L("naik", "rising")} ${s.stepUp}% ${L("setahun", "a year")}` : ""}`]] : []),
    [L("Tempoh", "Period"), `${date(w.start, lang)} - ${date(w.end, lang)}`], [L("Agihan", "Distributions"), s.reinvest ? L("Dilabur semula", "Reinvested") : L("Diterima sebagai tunai", "Taken as cash")], [L("Caj jualan", "Sales charge"), rows.map((r) => `${r.fund.name} ${r.chargeKnown ? `${r.charge}%` : "N/A (0%)"}`).join(", ")], [L("Kiraan caj", "Charge method"), o.settings.basis === "nav" ? L("Peratus daripada NAV seunit", "Percent of NAV per unit") : L("Peratus daripada jumlah pelaburan", "Percent of the amount invested")],
  ], 60);

  page();
  title(L("Simulasi pelaburan berkala", "Investment simulation"), L("Setiap dana menerima bayaran dan tarikh yang sama. Caj jualan sudah ditolak.", "Every fund receives the same payments on the same dates. The sales charge has been deducted."));
  if (ok.length) table(["", ...ok.map((r) => r.fund.name)], ([[L("Jumlah caruman", "Total contributions"), (x) => money(x.paid)], [L("Jumlah caj jualan", "Total sales charges"), (x) => money(x.charges)], [L("Jumlah bersih dilabur", "Net amount invested"), (x) => money(x.net)], [L("Unit terkumpul", "Units accumulated"), (x) => num(x.units, 2)], [L("Nilai akhir", "Final value"), (x) => money(x.value)], [L("Untung / rugi", "Profit / loss"), (x) => signedMoney(x.profit)], [L("Pulangan mutlak", "Absolute return"), (x) => pct(x.absolute)], ["XIRR", (x) => pct(x.xirr)], [L("Pulangan dana setahun (sebelum caj)", "Annualised fund return (before charge)"), (x) => pct(x.fundAnnual)]] as [string, (x: NonNullable<typeof sim>) => string][]).map(([k, f]) => [k, ...ok.map((r) => (r.sim.ok ? f(r.sim) : "N/A"))]));
  for (const r of rows) if (!r.sim.ok) { para(`${r.fund.name}: ${failText(r.sim, lang)}`, M, CW, 9, RED); y += 2; }
  const m = rows.map((r) => ({ f: r.fund, m: afterCharge(metrics(o.series(r.fund.id), w.last, w.first), r.fund.salesCharge, o.settings.basis, yearsBetween(w.first, w.last)) }));
  title(L("Prestasi sejarah", "Historical performance"), L(`Setakat ${date(w.last, lang)}. Pulangan tempoh adalah kumulatif, agihan dilabur semula, selepas caj jualan maksimum (N/A jika caj tidak direkodkan). CAGR, kejatuhan dan turun naik diukur sejak ${date(w.first, lang)} bagi semua dana.`, `As at ${date(w.last, lang)}. Period returns are cumulative, distributions reinvested, after the maximum sales charge (N/A where no charge is recorded). CAGR, drawdown and volatility are measured since ${date(w.first, lang)} for every fund.`));
  table(["", ...m.map((x) => x.f.name)], [[L("Tahun ini", "YTD"), ...m.map((x) => pct(x.m.ytd))], [L("1 tahun", "1 year"), ...m.map((x) => pct(x.m.y1))], [L("3 tahun", "3 years"), ...m.map((x) => pct(x.m.y3))], [L("5 tahun", "5 years"), ...m.map((x) => pct(x.m.y5))], [L("10 tahun", "10 years"), ...m.map((x) => pct(x.m.y10))], ["CAGR", ...m.map((x) => pct(x.m.cagr))], [L("Kejatuhan maksimum", "Maximum drawdown"), ...m.map((x) => pct(x.m.drawdown))], [L("Turun naik setahun", "Annualised volatility"), ...m.map((x) => pct(x.m.vol, 2, false))]]);
  const warn = mismatches(rows.map((r) => r.fund), lang); if (warn.length) { para(warn.join(" "), M, CW, 9, INK); y += 6; }
  page();
  const g = s.goal, r = goalResult(g), names = [L("Konservatif", "Conservative"), L("Sederhana", "Moderate"), L("Optimistik", "Optimistic"), L("Pasaran lemah", "Weak market")], rates = [...g.rates, DOWN], hue = [t.muted, t.gold, t.pos, t.neg], start = today();
  d.setFillColor(PALE); d.roundedRect(M, y - 6, CW, 11, 2, 2, "F"); font(9, true, "#86621f"); text(L("UNJURAN HIPOTESIS: kadar andaian, bukan prestasi sebenar dan tidak dijamin", "HYPOTHETICAL PROJECTION: assumed rates, not actual performance and not guaranteed"), W / 2, y + 0.8, "center"); y += 15;
  title(L(`Matlamat: ${o.goalName}`, `Goal: ${o.goalName}`), L(`Umur ${g.age} hingga ${g.targetAge}. Wang sedia ada ${money(g.savings)}, caruman bulanan ${money(g.monthly)}${g.stepUp ? `, naik ${g.stepUp}% setahun` : ""}. Sasaran ${money(r.target)}. Inflasi ${g.inflation}%.`, `Age ${g.age} to ${g.targetAge}. Amount held now ${money(g.savings)}, monthly contribution ${money(g.monthly)}${g.stepUp ? `, rising ${g.stepUp}% a year` : ""}. Target ${money(r.target)}. Inflation ${g.inflation}%.`));
  image([...rates.map((rate, i) => ({ id: `r${i}`, name: `${names[i]} ${rate}%`, color: hue[i], dashed: true, data: project({ ...r.plan, rate }).map((p) => [addMonths(start, p.m), p.value] as [string, number]) })), { id: "p", name: L("Modal dicarum", "Capital paid in"), color: t.dim, thin: true, data: project(r.plan).map((p) => [addMonths(start, p.m), p.paid] as [string, number]) }], 62);
  const all = rates.map((rate) => goalResult(g, rate));
  table(["", ...names.map((n, i) => `${n} ${rates[i]}%`)], [[L("Jumlah modal", "Total capital"), ...all.map((x) => money(x.paid))], [L("Nilai masa hadapan", "Future value"), ...all.map((x) => money(x.value))], [L("Kuasa beli hari ini", "In today's money"), ...all.map((x) => money(x.real))], [L("Lebihan / kekurangan", "Surplus / shortfall"), ...all.map((x) => signedMoney(x.gap))], [L("Caruman bulanan diperlukan", "Monthly contribution needed"), ...all.map((x) => (x.need === null ? "N/A" : money(Math.ceil(x.need))))]], 58);
  title(L("Kos menangguh", "The cost of waiting"), L(`Umur sasaran yang sama, pada ${r.plan.rate}% setahun. Wang sedia ada terus dilabur dalam semua kes; hanya caruman bulanan ditangguhkan.`, `Same target age, at ${r.plan.rate}% a year. The amount held now stays invested in every case; only the monthly contributions are delayed.`));
  const wait = [0, 3, 5, 10].map((n) => { const p = { ...r.plan, delay: n * 12 }; return n * 12 < r.months ? { n, v: finalValue(p).value, need: requiredMonthly(p, r.target) } : { n, v: null, need: null }; });
  table([L("Mula", "Start"), ...wait.map((x) => (x.n ? L(`${x.n} tahun lagi`, `${x.n} years later`) : L("Hari ini", "Today")))], [[L("Nilai pada umur sasaran", "Value at target age"), ...wait.map((x) => (x.v === null ? "N/A" : money(x.v)))], [L("Bulanan untuk capai sasaran", "Monthly to reach target"), ...wait.map((x) => (x.need === null ? "N/A" : money(Math.ceil(x.need))))]], 58);

  page();
  title(L("Dana, yuran dan caj", "Funds, fees and charges"), L("Yuran pengurusan dan pemegang amanah sudah termasuk dalam NAV.", "Management and trustee fees are already reflected in NAV."));
  const p2 = (v: number | null) => (v === null ? "N/A" : `${v.toFixed(2)}%`);
  table(["", ...m.map((x) => x.f.name)], [[L("Syarikat", "Provider"), ...m.map((x) => x.f.provider)], [L("Kategori", "Category"), ...m.map((x) => (x.f.assetClass ? category(x.f, lang) : assetName(null, lang)))], [L("Status Syariah", "Shariah status"), ...m.map((x) => shariahName(x.f.shariah, lang))], [L("Tahap risiko", "Risk rating"), ...m.map((x) => riskName(x.f.risk, lang))], [L("Yuran pengurusan setahun", "Management fee a year"), ...m.map((x) => p2(x.f.mgmtFee))], [L("Yuran pemegang amanah setahun", "Trustee fee a year"), ...m.map((x) => p2(x.f.trusteeFee))], [L("Caj jualan maksimum", "Maximum sales charge"), ...m.map((x) => p2(x.f.salesCharge))], [L("Penanda aras", "Benchmark"), ...m.map((x) => x.f.benchmarkName ?? "N/A")]]);
  for (const x of rows) if (x.fund.phsUrl) { para(`${x.fund.name}: ${L("Risalah Maklumat Penting Produk", "Product Highlights Sheet")}${x.fund.phsDate ? `, ${date(x.fund.phsDate, lang)}` : ""}, ${x.fund.phsUrl}`, M, CW, 8.5); y += 1.5; }
  title(L("Maksud istilah", "What these terms mean")); for (const [k, v] of TERMS[lang]) para(`${k}: ${v}`, M, CW, 8.5, INK); y += 7;
  title(L("Pendedahan risiko", "Risk disclosures")); for (const x of [...(demo ? [DEMO_NOTE[lang]] : []), ...DISCLAIMER[lang]]) { para(x, M, CW, 9, INK); y += 1.8; } y += 5;
  title(L("Sumber data", "Data sources")); if (demo) para(L("Data dijana oleh Wealth Lens untuk tujuan demonstrasi. Tiada sumber pasaran digunakan.", "Data generated by Wealth Lens for demonstration. No market source was used."), M, CW, 9, INK);
  else for (const x of rows) { const src = o.sources.filter((q) => q.fundId === x.fund.id), seen = [...new Set(src.map((q) => `${q.name}${q.url ? ` (${q.url})` : ""}${q.documentDate ? `, ${date(q.documentDate, lang)}` : ""}`))]; para(`${x.fund.name}: ${seen.join("; ")}. ${L("Disahkan", "Verified")} ${date(x.fund.verifiedAt, lang)}.`, M, CW, 9, INK); y += 1.5; }
  y += 2; para(L(`Data setakat ${date(w.last, lang)}.`, `Data as at ${date(w.last, lang)}.`), M, CW, 9, INK, true); y += 1.5;
  para(compliance.status === "approved" ? L(`Semakan pematuhan: diluluskan oleh ${compliance.reviewer}, ${date(compliance.date, lang)}, rujukan ${compliance.ref}.`, `Compliance review: approved by ${compliance.reviewer}, ${date(compliance.date, lang)}, reference ${compliance.ref}.`) : L("Semakan pematuhan: belum diluluskan. Untuk perbincangan individu sahaja, bukan untuk pemasaran atau edaran awam.", "Compliance review: not yet approved. For individual discussion only, not for marketing or public distribution."), M, CW, 9, INK);

  const n = d.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    d.setPage(i);
    if (demo) { d.saveGraphicsState(); d.setGState(new GState({ opacity: 0.11 })); d.setFont("helvetica", "bold"); d.setFontSize(150); d.setTextColor("#b98a2f"); d.text("DEMO", W / 2 + 14, H / 2 + 58, { align: "center", angle: 45 }); d.restoreGraphicsState(); }
    d.setDrawColor(LINE); d.setLineWidth(0.2); d.line(M, H - 21, W - M, H - 21); font(6.6, false, DIM); (d.splitTextToSize(clean(SHORT_RISK[lang]), CW - 22) as string[]).forEach((l, k) => d.text(l, M, H - 16.5 + k * 3.2)); text(`${i} / ${n}`, W - M, H - 16.5, "right"); if (demo) { font(7, true, "#86621f"); text("DEMO", W - M, H - 12.5, "right"); }
  }
  return d.output("blob");
}
