/**
 * Real funds the consultant wants to load first. Identity only: no prices, returns, fees or ratings are shipped with the app,
 * and none of these appear in Verified Data Mode until someone imports their prices and confirms the source.
 */
import type { Fund } from "./types.ts";

export const PROVIDERS = [
  { name: "Public Mutual", url: "https://www.publicmutual.com.my" },
  { name: "Kenanga Investors", url: "https://www.kenangainvestors.com.my" },
  { name: "Principal Asset Management", url: "https://www.principal.com.my" },
  { name: "AHAM Capital", url: "https://aham.com.my" },
  { name: "Eastspring Investments", url: "https://www.eastspring.com/my" },
  { name: "RHB Asset Management", url: "https://rhbgroup.com" },
  { name: "Manulife Investment Management", url: "https://www.manulifeim.com.my" },
  { name: "BIMB Investment", url: "https://www.bimbinvestment.com.my" },
];

export const blankFund = (o: Partial<Fund> & Pick<Fund, "id" | "name" | "provider">): Fund => ({
  kind: "fund", demo: false, code: null, isin: null, shareClass: null, manager: null, objective: null, assetClass: null, region: null, technology: false, shariah: null, risk: null, launchDate: null, currency: "MYR", sizeM: null, sizeDate: null, mgmtFee: null, trusteeFee: null, salesCharge: null, benchmarkId: null, benchmarkName: null, holdings: [], sectors: [], countries: [], factSheetUrl: null, phsUrl: null, sourceUrl: null, profileNote: null, verifiedAt: null, verifiedBy: null, ...o,
});

const kenanga = "Launch date and objective as listed on the Kenanga Investors fund page, seen through a web search on 23 Dec 2026. Check against the current fact sheet.";
export const seedFunds: Fund[] = [
  blankFund({ id: "pm-pief", name: "Public Islamic Equity Fund", code: "PIEF", provider: "Public Mutual", manager: "Public Mutual Berhad", shariah: true, assetClass: "equity", region: "my", mgmtFee: 1.5, trusteeFee: 0.06, salesCharge: 5, benchmarkName: "FTSE Bursa Malaysia EMAS Shariah Index", objective: "To achieve capital growth through a diverse selection of growth stocks that complies with Shariah principles.", sourceUrl: "https://www.publicmutual.com.my", phsUrl: "https://www.publicmutual.com.my/Product-Highlight?sc=15&langcode=E", phsDate: "2026-08-28", profileNote: "Read from the official Product Highlights Sheet on 23 Dec 2026. Commenced 17 June 2003 (last day of the initial offer); the launch date is not stated. Up to 30% of NAV may be in foreign markets. The sheet's average annual returns are total return divided by years, not CAGR, so do not compare them with figures in this app." }),
  blankFund({ id: "pm-pef", name: "Public Equity Fund", code: "PEF", provider: "Public Mutual", manager: "Public Mutual Berhad", shariah: false, assetClass: "equity", region: "my", mgmtFee: 1.5, trusteeFee: 0.06, salesCharge: 5, benchmarkName: "FTSE Bursa Malaysia KLCI", objective: "To achieve capital growth through the aggressive selection of growth stocks from diversified economic sectors.", sourceUrl: "https://www.publicmutual.com.my", phsUrl: "https://www.publicmutual.com.my/Product-Highlight?sc=13&langcode=E", phsDate: "2026-01-30", profileNote: "Read from the official Product Highlights Sheet on 23 Dec 2026. Commenced 4 September 2001 (last day of the initial offer); the launch date is not stated. Up to 30% of NAV may be in foreign markets. The sheet does not describe the fund as Shariah-compliant. The sheet's average annual returns are total return divided by years, not CAGR, so do not compare them with figures in this app." }),
  blankFund({ id: "kn-ksgf", name: "Kenanga Syariah Growth Fund", provider: "Kenanga Investors", shariah: true, assetClass: "equity", launchDate: "2002-01-29", objective: "Aims to provide unit holders with long-term capital growth by investing principally in equities that comply with Shariah requirements.", sourceUrl: "https://www.kenangainvestors.com.my/kenanga-syariah-growth-fund", profileNote: kenanga }),
  blankFund({ id: "kn-kgf", name: "Kenanga Growth Fund", provider: "Kenanga Investors", assetClass: "equity", launchDate: "2000-01-17", objective: "Aims to provide unit holders with long-term capital growth.", sourceUrl: "https://www.kenangainvestors.com.my/kenanga-growth-fund", profileNote: kenanga }),
];
