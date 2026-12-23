import type { Lang } from "./store";
const M = { ms: ["Jan", "Feb", "Mac", "Apr", "Mei", "Jun", "Jul", "Ogo", "Sep", "Okt", "Nov", "Dis"], en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] };
const grouped = (v: number, dp: number) => v.toLocaleString("en-MY", { minimumFractionDigits: dp, maximumFractionDigits: dp });
const sym = (c: string) => (c === "MYR" ? "RM" : c + " ");
/** Rounds first, so −0.4 never shows as "−RM0". */
export function money(v: number, dp = 0, cur = "MYR") { const r = Math.round(v * 10 ** dp) / 10 ** dp || 0; return `${r < 0 ? "−" : ""}${sym(cur)}${grouped(Math.abs(r), dp)}`; }
export const signedMoney = (v: number, dp = 0, cur = "MYR") => (Math.round(v * 10 ** dp) > 0 ? "+" : "") + money(v, dp, cur);
export function compact(v: number, cur = "MYR") { const a = Math.abs(v), s = v < 0 ? "−" : ""; const f = (x: number, u: string) => `${s}${sym(cur)}${Number(x.toFixed(a >= 1e6 ? 2 : x < 100 && x % 1 ? 1 : 0))}${u}`; return a >= 1e6 ? f(a / 1e6, "M") : a >= 1e3 ? f(a / 1e3, "K") : money(v, 0, cur); }
export function pct(v: number | null | undefined, dp = 2, sign = true) { if (v === null || v === undefined || !Number.isFinite(v)) return "N/A"; const r = Math.round(v * 100 * 10 ** dp) / 10 ** dp || 0; return `${r < 0 ? "−" : sign && r > 0 ? "+" : ""}${grouped(Math.abs(r), dp)}%`; }
export const num = (v: number, dp = 0) => grouped(v, dp);
export function date(d: string | null | undefined, lang: Lang) { if (!d) return "N/A"; const [y, m, x] = d.slice(0, 10).split("-").map(Number); return `${x} ${M[lang][m - 1]} ${y}`; }
export const monthYear = (d: string, lang: Lang) => `${M[lang][Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;
export const months = (lang: Lang) => M[lang];
export const today = () => { const t = new Date(); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`; };
