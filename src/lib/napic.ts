// NAPIC's Open Sales Data: the completed sales the Valuation and Property Services Department publishes for download.
import { guessMapping, parseCsv, toSheet } from "./import.ts";
import { MARKET_FIELDS, mapUnits, marketRows, RADAR_STATES, readMonth, type MarketRow } from "./market.ts";

export const NAPIC_NAME = "NAPIC Open Sales Data";
export const NAPIC_PAGE = "https://napic.jpph.gov.my/en/open-sales-data";
/** Another address is only for the tests. */
const site = () => process.env.NAPIC_DATA_URL || "https://public.tableau.com";
/** The radar compares sales of the last three years; a month more keeps the edge complete until the next copy. */
const DAYS = 1095 + 31;

async function get(path: string, ms: number) {
  const res = await fetch(site() + path, { cache: "no-store", signal: AbortSignal.timeout(ms) });
  if (!res.ok) throw new Error(`NAPIC answered ${res.status}`);
  return res;
}

/** When NAPIC last published. Throws when the publisher has switched downloads off. */
export async function napicVersion(): Promise<number> {
  const w = await (await get("/profile/api/single_workbook/NewPublishOpenDataMei2024", 20_000)).json() as { lastPublishDate?: unknown; allowDataAccess?: unknown };
  if (w.allowDataAccess !== true) throw new Error("NAPIC no longer allows downloads");
  if (typeof w.lastPublishDate !== "number") throw new Error("NAPIC gave no publish date");
  return w.lastPublishDate;
}

/** Only sales that can be compared: a known type, a price, a size and a recent date. */
export function napicRows(csv: string, state: string, now = Date.now()): MarketRow[] {
  const sheet = toSheet(state, parseCsv(csv));
  if (!sheet) return [];
  const mapping = mapUnits(sheet.headers, guessMapping(sheet.headers, MARKET_FIELDS)), at = mapping.indexOf("dated"), since = new Date(now - DAYS * 864e5).toISOString().slice(0, 10);
  if (["category", "price", "dated", "scheme"].some((k) => !mapping.includes(k))) throw new Error("NAPIC changed the layout of its file");
  const months = new Map<unknown, boolean>();
  const recent = sheet.rows.filter((r) => { const v = r[at]; let ok = months.get(v); if (ok === undefined) months.set(v, ok = (readMonth(v) ?? "") >= since); return ok; });
  return marketRows({ ...sheet, rows: recent }, mapping, { source: "Transaction", source_name: NAPIC_NAME, unit: "sqm", state }).flatMap((r) => (r.data && r.data.state === state && (r.data.land_sqft || r.data.built_up_sqft) ? [r.data] : []));
}

/** NAPIC's page opens on Kuala Lumpur and answers with an empty file when that name is asked for. Rows of another state are left out by their district. */
const ask = (state: string, district?: string) => (state === "Kuala Lumpur" ? "" : `&State=${encodeURIComponent(state)}`) + (district ? `&District=${encodeURIComponent(district)}` : "");

export async function napicSales(state: (typeof RADAR_STATES)[number], district?: string) {
  return napicRows(await (await get(`/views/NewPublishOpenDataMei2024/Dashboard1.csv?:showVizHome=no${ask(state, district)}`, 60_000)).text(), state);
}
