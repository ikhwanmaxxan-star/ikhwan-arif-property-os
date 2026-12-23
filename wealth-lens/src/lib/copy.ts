import type { Lang } from "./store";
import type { SimFail } from "./finance";
import { date } from "./format";
import type { AssetClass, Freq, Fund, Region, Strategy } from "./types";

type Pair = [ms: string, en: string];
const pick = (p: Pair | undefined, l: Lang) => (p ? p[l === "ms" ? 0 : 1] : "N/A");
const asset: Record<AssetClass, Pair> = { equity: ["Ekuiti", "Equity"], balanced: ["Seimbang", "Balanced"], mixed: ["Aset campuran", "Mixed asset"], fixed: ["Pendapatan tetap", "Fixed income"], sukuk: ["Sukuk", "Sukuk"], money: ["Pasaran wang", "Money market"] };
const region: Record<Region, Pair> = { my: ["Malaysia", "Malaysia"], global: ["Global", "Global"], apac: ["Asia Pasifik", "Asia Pacific"], us: ["Amerika Syarikat", "United States"], china: ["China", "China"] };
const risk: Pair[] = [["Sangat rendah", "Very low"], ["Rendah", "Low"], ["Sederhana", "Moderate"], ["Tinggi", "High"], ["Sangat tinggi", "Very high"]];
export const assetName = (a: AssetClass | null, l: Lang) => pick(a ? asset[a] : undefined, l);
export const regionName = (a: Region | null, l: Lang) => pick(a ? region[a] : undefined, l);
export const riskName = (r: number | null, l: Lang) => pick(r ? risk[Math.round(r) - 1] : undefined, l);
export const shariahName = (s: boolean | null, l: Lang) => pick(s === null ? undefined : s ? ["Patuh Syariah", "Shariah-compliant"] : ["Konvensional", "Conventional"], l);
export const category = (f: Fund, l: Lang) => [assetName(f.assetClass, l), regionName(f.region, l), f.technology ? pick(["Teknologi", "Technology"], l) : ""].filter((x) => x && x !== "N/A").join(" · ") || "N/A";
export const strategyName = (s: Strategy, l: Lang) => pick({ lump: ["Sekali gus", "Lump sum"], dca: ["DCA", "DCA"], both: ["Sekali gus + DCA", "Lump sum + DCA"] }[s] as Pair, l);
export const freqName = (s: Freq, l: Lang) => pick({ monthly: ["Bulanan", "Monthly"], quarterly: ["Suku tahunan", "Quarterly"], yearly: ["Tahunan", "Yearly"] }[s] as Pair, l);

export function failText(f: SimFail, l: Lang): string {
  const d = date(f.date, l);
  return pick(({
    "no-data": ["Tiada sejarah NAV untuk dana ini.", "There is no NAV history for this fund."],
    "starts-later": [`Sejarah harga bermula ${d}, selepas tarikh mula pilihan anda. Pilih tempoh lebih pendek.`, `Prices begin on ${d}, after your chosen start. Pick a shorter period.`],
    "ends-earlier": [`Harga terakhir ialah ${d}, sebelum tarikh tamat pilihan anda.`, `The last price is ${d}, before your chosen end date.`],
    gap: [`Rekod NAV terputus selepas ${d}. Simulasi memerlukan harga dalam 10 hari bagi setiap tarikh.`, `NAV records have a gap after ${d}. The simulation needs a price within 10 days of every date.`],
    "no-money": ["Masukkan jumlah pelaburan untuk mula.", "Enter an amount to begin."],
    "bad-range": ["Tarikh tamat mesti selepas tarikh mula.", "The end date must be after the start date."],
  } satisfies Record<SimFail["reason"], Pair>)[f.reason], l);
}

/** Differences that make a side-by-side comparison less than like for like. */
export function mismatches(funds: Fund[], l: Lang): string[] {
  const out: string[] = [], differ = <T,>(f: (x: Fund) => T) => new Set(funds.map(f)).size > 1;
  if (funds.length < 2) return out;
  const add = (ms: string, en: string) => out.push(l === "ms" ? ms : en);
  if (differ((f) => f.assetClass)) add("Kelas aset berbeza: dana ekuiti dan sukuk, misalnya, mempunyai tujuan dan risiko yang berlainan.", "Different asset classes: equity and sukuk funds, for example, have different purposes and risks.");
  if (differ((f) => f.region)) add("Pendedahan geografi berbeza.", "Different geographical exposure.");
  if (differ((f) => f.currency)) add("Mata wang berbeza: pulangan tidak ditukar kepada RM.", "Different currencies: returns are not converted to RM.");
  if (differ((f) => f.risk)) add("Tahap risiko berbeza: pulangan lebih tinggi biasanya datang dengan turun naik lebih besar.", "Different risk ratings: higher returns usually come with bigger swings.");
  return out;
}

/** Plain meanings for the technical words the figures use. */
export const TERMS: Record<Lang, [string, string][]> = {
  ms: [["NAV", "Harga seunit dana, selepas yuran pengurusan."], ["DCA", "Melabur jumlah sama secara berkala, tidak kira harga naik atau turun."], ["CAGR", "Kadar pertumbuhan setahun yang disekatakan. Pulangan sebenar berbeza setiap tahun."], ["XIRR", "Pulangan setahun yang mengambil kira jumlah dan tarikh setiap bayaran anda."], ["Kejatuhan maksimum", "Penurunan terbesar daripada titik tertinggi sebelum pulih."], ["Turun naik setahun", "Sejauh mana nilai bergerak naik dan turun. Lebih tinggi bermakna kurang stabil."]],
  en: [["NAV", "The price of one unit of the fund, after the management fee."], ["DCA", "Investing the same amount at regular intervals, whether prices are up or down."], ["CAGR", "Growth per year, smoothed out. Actual returns differ every year."], ["XIRR", "Return per year that takes into account the size and date of each of your payments."], ["Maximum drawdown", "The largest fall from a high point before recovering."], ["Annualised volatility", "How far the value moves up and down. Higher means less steady."]],
};
export const DISCLAIMER: Record<Lang, string[]> = {
  ms: [
    "Prestasi lampau bukan petunjuk prestasi masa hadapan.",
    "Nilai pelaburan dan agihan, jika ada, boleh naik atau turun. Pulangan dan modal tidak dijamin.",
    "Yuran dan caj terlibat. Yuran pengurusan sudah diambil kira dalam NAV. Caj jualan ditolak di awal, mengurangkan jumlah yang dilaburkan dan merendahkan pulangan anda.",
    "Unjuran adalah hipotesis berdasarkan kadar andaian, bukan ramalan atau janji pulangan.",
    "Baca dan fahami prospektus serta Risalah Maklumat Penting Produk sebelum melabur. Pertimbangkan keperluan, matlamat dan toleransi risiko anda, dan dapatkan nasihat profesional jika perlu.",
    "Bahan ini belum disemak oleh Suruhanjaya Sekuriti Malaysia.",
    "Wealth Lens ialah alat bantu persembahan milik perunding. Ia bukan aplikasi rasmi Public Mutual atau mana-mana syarikat pengurusan unit amanah.",
  ],
  en: [
    "Past performance is not indicative of future performance.",
    "The value of investments and any distributions may go up or down. Returns and capital are not guaranteed.",
    "Fees and charges apply. The management fee is already reflected in NAV. The sales charge is taken upfront, reduces the amount invested and lowers your return.",
    "Projections are hypothetical and based on assumed rates. They are not forecasts or promises of return.",
    "Read and understand the prospectus and Product Highlights Sheet before investing. Consider your needs, goals and risk tolerance, and seek professional advice where needed.",
    "This material has not been reviewed by the Securities Commission Malaysia.",
    "Wealth Lens is a consultant's own presentation aid. It is not an official application of Public Mutual or any unit trust management company.",
  ],
};
export const SHORT_RISK: Record<Lang, string> = {
  ms: "Prestasi lampau bukan petunjuk prestasi masa hadapan. Nilai pelaburan boleh naik atau turun dan pulangan tidak dijamin. Yuran dan caj terlibat. Bahan ini belum disemak oleh Suruhanjaya Sekuriti Malaysia.",
  en: "Past performance is not indicative of future performance. Investment values may rise or fall and returns are not guaranteed. Fees and charges apply. This material has not been reviewed by the Securities Commission Malaysia.",
};
export const DEMO_NOTE: Record<Lang, string> = {
  ms: "Data demo. Dana, harga dan pulangan yang dipaparkan adalah rekaan dan tidak mewakili mana-mana dana sebenar.",
  en: "Demo data. The funds, prices and returns shown are fictional and do not represent any real fund.",
};
