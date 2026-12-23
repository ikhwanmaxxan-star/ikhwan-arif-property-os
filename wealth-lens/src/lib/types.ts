export type Mode = "demo" | "verified";
export type AssetClass = "equity" | "balanced" | "mixed" | "fixed" | "sukuk" | "money";
export type Region = "my" | "global" | "apac" | "us" | "china";
export type Slice = { name: string; pct: number };

export type Fund = {
  id: string;
  kind: "fund" | "benchmark";
  /** Demo funds are fictional. They never appear in Verified Data Mode, and real funds never appear in Demo Mode. */
  demo: boolean;
  name: string;
  code: string | null;
  isin: string | null;
  shareClass: string | null;
  provider: string;
  manager: string | null;
  objective: string | null;
  assetClass: AssetClass | null;
  region: Region | null;
  technology: boolean;
  shariah: boolean | null;
  /** 1 (very low) to 5 (very high). */
  risk: number | null;
  launchDate: string | null;
  currency: string;
  /** Fund size in millions of the fund's currency. */
  sizeM: number | null;
  sizeDate: string | null;
  /** Percent a year. Already inside NAV: shown to the client, never deducted again. */
  mgmtFee: number | null;
  trusteeFee: number | null;
  /** Maximum sales charge, percent. */
  salesCharge: number | null;
  benchmarkId: string | null;
  benchmarkName: string | null;
  holdings: Slice[];
  sectors: Slice[];
  countries: Slice[];
  factSheetUrl: string | null;
  phsUrl: string | null;
  /** Issue date of the Product Highlights Sheet, stated wherever clients are pointed to it. */
  phsDate?: string | null;
  sourceUrl: string | null;
  /** Where the profile details (not the prices) were read, and when. */
  profileNote: string | null;
  /** Set only when a person confirms the data against its source. */
  verifiedAt: string | null;
  verifiedBy: string | null;
};

export type NavPoint = { d: string; nav: number };
/** perUnit is in the fund's currency, for units held before any split on the same date. */
export type Distribution = { d: string; perUnit: number };
/** ratio 2 means one unit became two. */
export type Split = { d: string; ratio: number };
export type Prices = { fundId: string; nav: NavPoint[]; dists: Distribution[]; splits: Split[] };

export type SourceRecord = {
  id: string; fundId: string; kind: "nav" | "dist" | "split" | "fund";
  name: string; url: string | null; documentDate: string | null; importedAt: string; rows: number; file: string | null;
};

export type Freq = "monthly" | "quarterly" | "yearly";
export type Strategy = "lump" | "dca" | "both";
/** nav: units = amount / (1 + charge) / NAV. gross: units = amount x (1 - charge) / NAV. */
export type ChargeBasis = "nav" | "gross";
export type Plan = {
  strategy: Strategy; initial: number; recurring: number; freq: Freq; stepUp: number;
  start: string; end: string; charge: number; basis: ChargeBasis; reinvest: boolean;
};
