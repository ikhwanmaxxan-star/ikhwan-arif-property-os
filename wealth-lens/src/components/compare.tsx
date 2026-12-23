"use client";
import { ArrowDown, ArrowUp, ArrowUpDown, Award, SlidersHorizontal } from "lucide-react";
import { useMemo, useState } from "react";
import { assetName, category, mismatches, regionName, riskName, shariahName } from "@/lib/copy";
import { yearsBetween } from "@/lib/finance";
import { date, num, pct } from "@/lib/format";
import { ASSETS, quality } from "@/lib/import";
import { afterCharge, best, BETTER, compare, metrics, sortValue, yearly, type Metrics, type SortKey } from "@/lib/metrics";
import { PROVIDERS } from "@/lib/registry";
import { useL, useLang, useStore, useWindow } from "@/lib/store";
import type { Fund } from "@/lib/types";
import { Dot, useColors } from "./chart";
import { go } from "./route";
import { FundChips, FundPicker, NoFunds, Terms } from "./shared";
import { cn, Delta, Notice, Panel, Select } from "./ui";

export const TOPICS = ["all", "equity-my", "equity-global", "apac", "equity-us", "tech", "china", ...ASSETS.filter((a) => a !== "equity")] as const;
type Filters = { provider: string; shariah: string; topic: (typeof TOPICS)[number]; risk: string; currency: string };
const NONE: Filters = { provider: "all", shariah: "all", topic: "all", risk: "all", currency: "all" };
const matches = (f: Fund, x: Filters) => (x.provider === "all" || f.provider === x.provider) && (x.shariah === "all" || f.shariah === (x.shariah === "yes")) && (x.risk === "all" || String(f.risk) === x.risk) && (x.currency === "all" || f.currency === x.currency)
  && (x.topic === "all" || (x.topic === "tech" ? f.technology : x.topic === "apac" || x.topic === "china" ? f.region === x.topic : x.topic.startsWith("equity-") ? f.assetClass === "equity" && f.region === x.topic.slice(7) : f.assetClass === x.topic));

export function useFilters(all: Fund[]) {
  const [f, setF] = useState(NONE), L = useL(), lang = useLang();
  const list = useMemo(() => all.filter((x) => matches(x, f)), [all, f]), on = Object.values(f).some((v) => v !== "all");
  const providers = [...new Set([...PROVIDERS.map((p) => p.name), ...all.map((x) => x.provider)])], currencies = [...new Set(["MYR", ...all.map((x) => x.currency)])];
  const any = (ms: string, en: string) => ({ v: "all", label: L(ms, en) });
  const topic = (t: string) => t === "all" ? L("Semua kategori", "All categories") : t === "tech" ? L("Teknologi", "Technology") : t === "apac" || t === "china" ? regionName(t, lang) : t.startsWith("equity-") ? `${assetName("equity", lang)} ${regionName(t.slice(7) as "my", lang)}` : assetName(t as "sukuk", lang);
  const ui = <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-5">
    <Select hideLabel label={L("Syarikat", "Provider")} value={f.provider} onChange={(provider) => setF({ ...f, provider })} options={[any("Semua syarikat", "All providers"), ...providers.map((v) => ({ v, label: v }))]} />
    <Select hideLabel label={L("Kategori", "Category")} value={f.topic} onChange={(t) => setF({ ...f, topic: t })} options={TOPICS.map((v) => ({ v, label: topic(v) }))} />
    <Select hideLabel label={L("Status Syariah", "Shariah status")} value={f.shariah} onChange={(shariah) => setF({ ...f, shariah })} options={[any("Syariah & konvensional", "Shariah & conventional"), { v: "yes", label: shariahName(true, lang) }, { v: "no", label: shariahName(false, lang) }]} />
    <Select hideLabel label={L("Risiko", "Risk")} value={f.risk} onChange={(risk) => setF({ ...f, risk })} options={[any("Semua risiko", "All risk ratings"), ...[1, 2, 3, 4, 5].map((v) => ({ v: String(v), label: riskName(v, lang) }))]} />
    <Select hideLabel label={L("Mata wang", "Currency")} value={f.currency} onChange={(currency) => setF({ ...f, currency })} options={[any("Semua mata wang", "All currencies"), ...currencies.map((v) => ({ v, label: v }))]} />
  </div>;
  return { list, ui, on, clear: () => setF(NONE) };
}

export function useMetrics() {
  const { selected, series } = useStore(), w = useWindow();
  return useMemo(() => {
    const data = selected.map((f) => ({ f, s: series(f.id) })).filter((x) => x.s.d.length);
    if (!data.length || !w) return null;
    return { asOf: w.last, from: w.first, rows: data.map(({ f, s }) => ({ f, m: metrics(s, w.last, w.first), lastPrice: s.d[s.d.length - 1] })) };
  }, [selected, series, w]);
}

export function Compare({ present }: { present?: boolean }) {
  const { funds, session, toggleFund, prices, settings: { basis } } = useStore(), x = useMetrics(), L = useL(), lang = useLang(), { fund: color } = useColors(), filters = useFilters(funds);
  const [sort, setSort] = useState<{ k: SortKey; dir: 1 | -1 } | null>(null), [annual, setAnnual] = useState(false), [net, setNet] = useState(true);
  if (!x) return <NoFunds />;
  const years = yearsBetween(x.from, x.asOf), rows = x.rows.map((r) => (net ? { ...r, m: afterCharge(r.m, r.f.salesCharge, basis, years) } : r)); if (sort) rows.sort((a, b) => compare(sortValue(a.f, a.m, sort.k), sortValue(b.f, b.m, sort.k), sort.dir));
  const perf = (m: Metrics, k: keyof Metrics, n?: number) => <Delta v={annual && n && n > 1 ? yearly(m[k], n) : m[k]} />;
  const text = (v: string | null) => v ?? "N/A", ann = annual ? L(" setahun", " p.a.") : "";
  const cols: { k: SortKey; label: string; cell: (f: Fund, m: Metrics) => React.ReactNode }[] = [
    { k: "ytd", label: L("Tahun ini", "YTD"), cell: (_, m) => perf(m, "ytd") }, { k: "y1", label: L("1 tahun", "1 year"), cell: (_, m) => perf(m, "y1") }, { k: "y3", label: L("3 tahun", "3 years") + ann, cell: (_, m) => perf(m, "y3", 3) }, { k: "y5", label: L("5 tahun", "5 years") + ann, cell: (_, m) => perf(m, "y5", 5) }, { k: "y10", label: L("10 tahun", "10 years") + ann, cell: (_, m) => perf(m, "y10", 10) },
    { k: "cagr", label: L("Setahun (CAGR)", "Annualised (CAGR)"), cell: (_, m) => perf(m, "cagr") }, { k: "drawdown", label: L("Kejatuhan maksimum", "Maximum drawdown"), cell: (_, m) => perf(m, "drawdown") }, { k: "vol", label: L("Turun naik setahun", "Annualised volatility"), cell: (_, m) => pct(m.vol, 2, false) },
    { k: "risk", label: L("Tahap risiko", "Risk rating"), cell: (f) => riskName(f.risk, lang) }, { k: "fee", label: L("Yuran pengurusan", "Management fee"), cell: (f) => (f.mgmtFee === null ? "N/A" : `${f.mgmtFee.toFixed(2)}%`) }, { k: "charge", label: L("Caj jualan (maks.)", "Sales charge (max)"), cell: (f) => (f.salesCharge === null ? "N/A" : `${f.salesCharge.toFixed(2)}%`) },
    { k: "manager", label: L("Pengurus dana", "Fund manager"), cell: (f) => f.manager ?? f.provider }, { k: "category", label: L("Kategori", "Category"), cell: (f) => category(f, lang) }, { k: "shariah", label: L("Status Syariah", "Shariah status"), cell: (f) => shariahName(f.shariah, lang) }, { k: "launch", label: L("Tarikh pelancaran", "Inception date"), cell: (f) => date(f.launchDate, lang) }, { k: "size", label: L("Saiz dana", "Fund size"), cell: (f) => (f.sizeM === null ? "N/A" : `${f.currency === "MYR" ? "RM" : f.currency + " "}${num(f.sizeM)} ${L("juta", "million")}`) }, { k: "benchmark", label: L("Penanda aras", "Benchmark"), cell: (f) => text(f.benchmarkName) },
  ];
  const head = (k: SortKey, label: string) => { const on = sort?.k === k, I = on ? (sort.dir === 1 ? ArrowUp : ArrowDown) : ArrowUpDown; return <th key={k} className={cn("th", k === "name" && "sticky left-0 z-10 bg-panel")} aria-sort={on ? (sort.dir === 1 ? "ascending" : "descending") : "none"}><button type="button" onClick={() => setSort(on ? (sort.dir === -1 ? { k, dir: 1 } : null) : { k, dir: -1 })} className={cn("inline-flex min-h-9 items-center gap-1.5 hover:text-ink", on && "text-ink")}>{label}<I className="size-3.5" /></button></th>; };
  const tops = Object.fromEntries(cols.map((c) => [c.k, BETTER[c.k] ? best(rows.map((r) => sortValue(r.f, r.m, c.k) as number | null), c.k) : null]));
  const warn = mismatches(rows.map((r) => r.f), lang), stale = rows.filter((r) => r.lastPrice > x.asOf), short = x.rows.filter((r) => r.m.y10 === null), unknown = net ? rows.filter((r) => r.f.salesCharge === null) : [];
  const holes = rows.filter((r) => { const p = prices(r.f.id); return p && quality(p).some((q) => q.code === "gap"); });

  return <div className="space-y-5">
    {!present && <Panel title={L("Pilih sehingga 5 dana", "Choose up to 5 funds")} action={filters.on ? <button type="button" className="btn btn-ghost" onClick={filters.clear}>{L("Kosongkan tapisan", "Clear filters")}</button> : <SlidersHorizontal className="size-5 text-dim" aria-hidden />}>
      {filters.ui}
      <div className="mt-4 flex flex-wrap items-center gap-2"><FundPicker list={filters.list} /><FundChips /></div>
      {filters.on && <p className="mt-3 text-sm text-dim">{L(`${filters.list.length} dana sepadan dengan tapisan.`, `${filters.list.length} funds match the filters.`)}{filters.list.filter((f) => !session.ids.includes(f.id)).slice(0, 3).map((f) => <button key={f.id} type="button" className="ml-3 font-semibold text-ink underline underline-offset-4" onClick={() => toggleFund(f.id)}>+ {f.name}</button>)}</p>}
    </Panel>}
    {present && <div className="flex flex-wrap items-center gap-2"><FundPicker /><FundChips /></div>}

    {rows.length > 1 && <Panel title={L("Ringkasan mudah", "In plain words")} note={L(`Diukur untuk semua dana dari ${date(x.from, lang)} hingga ${date(x.asOf, lang)}`, `Measured for every fund from ${date(x.from, lang)} to ${date(x.asOf, lang)}`)}><Summary rows={rows} years={years} /></Panel>}
    {warn.length > 0 && <Notice tone="warn" title={L("Dana ini tidak serupa sepenuhnya", "These funds are not like for like")}><ul className="space-y-1">{warn.map((w) => <li key={w}>{w}</li>)}</ul></Notice>}

    <Panel title={L("Jadual perbandingan", "Comparison table")} note={L(`Setakat ${date(x.asOf, lang)}. Pulangan ${annual ? "3, 5 dan 10 tahun ditunjukkan setahun" : "tempoh adalah kumulatif"}, termasuk agihan dilabur semula, ${net ? "selepas caj jualan maksimum" : "sebelum caj jualan"}. CAGR, kejatuhan dan turun naik diukur sejak ${date(x.from, lang)}.`, `As at ${date(x.asOf, lang)}. ${annual ? "3, 5 and 10-year returns are shown per year" : "Period returns are cumulative"}, with distributions reinvested, ${net ? "after the maximum sales charge" : "before sales charge"}. CAGR, drawdown and volatility are measured since ${date(x.from, lang)}.`)}
      action={<div className="flex flex-wrap gap-2"><button type="button" className="btn" onClick={() => setNet(!net)}>{net ? L("Tunjuk sebelum caj", "Show before charge") : L("Tunjuk selepas caj", "Show after charge")}</button><button type="button" className="btn" aria-pressed={annual} onClick={() => setAnnual(!annual)}>{annual ? L("Tunjuk kumulatif", "Show cumulative") : L("Tunjuk setahun", "Show per year")}</button></div>}>
      <div className="scroll-x -mx-5 px-5 md:-mx-6 md:px-6"><table className="w-full text-sm"><thead><tr>{head("name", L("Dana", "Fund"))}{cols.map((c) => head(c.k, c.label))}</tr></thead>
        <tbody>{rows.map(({ f, m }) => <tr key={f.id}><td className="td sticky left-0 z-10 bg-panel"><button type="button" disabled={present} onClick={() => go("funds", f.id)} className="flex min-h-9 max-w-52 min-w-40 items-center gap-2.5 text-left font-semibold whitespace-normal disabled:opacity-100"><Dot color={color(f.id)} />{f.name}</button></td>
          {cols.map((c) => { const win = tops[c.k] !== null && sortValue(f, m, c.k) === tops[c.k]; return <td key={c.k} className="td"><span className={cn("inline-flex items-center gap-1.5", win && "rounded-md bg-gold/12 px-2 py-1 ring-1 ring-gold/35")}>{win && <Award className="size-3.5 text-gold" aria-label={L("Terbaik", "Best")} />}{c.cell(f, m)}</span></td>; })}</tr>)}</tbody></table></div>
      <p className="mt-4 flex items-start gap-2 text-xs text-dim"><Award className="mt-0.5 size-3.5 shrink-0 text-gold" />{L("Nilai terbaik bagi setiap ukuran, tanpa mengira syarikat. N/A bermaksud data tidak mencukupi, bukan 0%.", "Best value for each measure, whichever the provider. N/A means there is not enough data, not 0%.")}</p>
      <div className="mt-3 space-y-2">{unknown.length > 0 && <Notice tone="warn">{L(`Caj jualan ${unknown.map((r) => r.f.name).join(", ")} tidak direkodkan, jadi pulangan selepas caj tidak dapat dikira.`, `No sales charge is recorded for ${unknown.map((r) => r.f.name).join(", ")}, so returns after charge cannot be calculated.`)}</Notice>}<Terms />{stale.length > 0 && <Notice>{L(`Harga ${stale.map((r) => r.f.name).join(", ")} lebih baharu, tetapi semua dana diukur setakat ${date(x.asOf, lang)} supaya adil.`, `${stale.map((r) => r.f.name).join(", ")} has newer prices, but every fund is measured as at ${date(x.asOf, lang)} to be fair.`)}</Notice>}
        {holes.length > 0 && <Notice tone="warn">{L(`Rekod NAV tidak lengkap untuk ${holes.map((r) => r.f.name).join(", ")}. Kejatuhan sebenar mungkin lebih besar daripada yang ditunjukkan.`, `NAV records are incomplete for ${holes.map((r) => r.f.name).join(", ")}. The real drawdown may be larger than shown.`)}</Notice>}
        {short.length > 0 && <Notice>{L(`Tiada pulangan 10 tahun untuk ${short.map((r) => r.f.name).join(", ")}: sejarah harga belum mencukupi.`, `No 10-year return for ${short.map((r) => r.f.name).join(", ")}: the price history is not long enough.`)}</Notice>}</div>
    </Panel>
  </div>;
}

function Summary({ rows, years }: { rows: { f: Fund; m: Metrics }[]; years: number }) {
  const L = useL(), of = (k: keyof Metrics, dir: 1 | -1) => [...rows].filter((r) => r.m[k] !== null).sort((a, b) => (a.m[k]! - b.m[k]!) * dir)[0];
  const high = of("cagr", -1), calm = of("vol", 1), fall = of("drawdown", 1), mild = of("drawdown", -1), fees = rows.filter((r) => r.f.mgmtFee !== null).sort((a, b) => a.f.mgmtFee! - b.f.mgmtFee!);
  const items: { t: string; d: string }[] = [];
  if (high) items.push({ t: L("Pertumbuhan", "Growth"), d: L(`${high.f.name} mencatat pertumbuhan tertinggi, kira-kira ${pct(high.m.cagr, 1, false)} setahun selama ${num(years, 1)} tahun.`, `${high.f.name} grew the most, about ${pct(high.m.cagr, 1, false)} a year over ${num(years, 1)} years.`) });
  if (calm) items.push({ t: L("Kestabilan", "Steadiness"), d: L(`${calm.f.name} paling kurang turun naik. Nilainya bergerak lebih lancar daripada dana lain.`, `${calm.f.name} moved up and down the least, so its ride was the smoothest.`) });
  if (fall && mild) items.push({ t: L("Masa sukar", "Hard times"), d: L(`Pada tahap terburuk, RM10,000 dalam ${fall.f.name} jatuh kepada kira-kira RM${num(10000 * (1 + fall.m.drawdown!))}${mild !== fall ? `, berbanding RM${num(10000 * (1 + mild.m.drawdown!))} dalam ${mild.f.name}` : ""}.`, `At its worst, RM10,000 in ${fall.f.name} fell to about RM${num(10000 * (1 + fall.m.drawdown!))}${mild !== fall ? `, against RM${num(10000 * (1 + mild.m.drawdown!))} in ${mild.f.name}` : ""}.`) });
  if (fees.length > 1) items.push({ t: L("Kos", "Cost"), d: L(`${fees[0].f.name} mengenakan yuran pengurusan terendah, ${fees[0].f.mgmtFee}% setahun. Yuran ini sudah ditolak dalam NAV.`, `${fees[0].f.name} has the lowest management fee, ${fees[0].f.mgmtFee}% a year. It is already taken out of NAV.`) });
  return <><dl className="grid gap-x-10 gap-y-5 md:grid-cols-2">{items.map((i) => <div key={i.t}><dt className="font-semibold">{i.t}</dt><dd className="mt-0.5 text-dim">{i.d}</dd></div>)}</dl><p className="mt-5 border-t border-line pt-4 text-sm text-dim">{L("Dana yang sesuai bergantung pada matlamat, tempoh dan tahap selesa anda dengan risiko, bukan pada prestasi lampau semata-mata.", "The right fund depends on your goal, time frame and comfort with risk, not on past performance alone.")}</p></>;
}
