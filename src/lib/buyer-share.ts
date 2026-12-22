import type { Criteria } from "./buyer";
import { formatNumber, formatRM } from "./format";
import type { MasterRow } from "./types";

type Row = MasterRow & { match?: { score: number } };
const priceOf = (r: Row, txn: Criteria["txn"]) => (txn === "For Rent" ? r.rental_price : r.asking_price);
const psf = (r: Row, txn: Criteria["txn"]) => { const p = priceOf(r, txn); return p && r.built_up_sqft ? p / r.built_up_sqft : null; };

/** For the buyer: facts only. The other agent, commission, source, notes and the original wording stay out. */
export function buyerSummary(rows: Row[], txn: Criteria["txn"], me: string) {
  const items = rows.map((r, i) => {
    const p = priceOf(r, txn);
    return [`${rows.length > 1 ? `${i + 1}. ` : ""}*${[r.category ?? "Rumah", r.project_name].filter(Boolean).join(", ")}*`,
      [r.area ?? r.city, r.state].filter(Boolean).join(", "), p != null && `${formatRM(p)}${txn === "For Rent" ? " sebulan" : ""}`,
      [r.bedrooms != null && `${r.bedrooms} bilik`, r.bathrooms != null && `${r.bathrooms} bilik air`, r.built_up_sqft != null && formatNumber(r.built_up_sqft, "sqft")].filter(Boolean).join(", "),
      [r.tenure, r.bumi_status, r.lot_position, r.renovation, r.furnishing].filter(Boolean).join(", "), `Ref: ${r.code}`].filter(Boolean).join("\n");
  });
  return [`Hi, ini pilihan rumah yang sesuai dengan permintaan awak:`, ...items, "Tertarik dengan yang mana? Saya boleh semak availability dan aturkan viewing.", ...(me ? [me] : [])].join("\n\n");
}

type Line = { label: string; show: (r: Row, txn: Criteria["txn"]) => string | null | undefined | false; value?: (r: Row, txn: Criteria["txn"]) => number | null; best?: "min" | "max" };
export const COMPARE: Line[] = [
  { label: "Match", show: (r) => r.match && `${r.match.score}%`, value: (r) => r.match?.score ?? null }, { label: "Price", show: (r, t) => priceOf(r, t) != null && formatRM(priceOf(r, t)), value: priceOf, best: "min" },
  { label: "Price per sqft", show: (r, t) => psf(r, t) != null && formatRM(Math.round(psf(r, t)! * 100) / 100), value: psf, best: "min" },
  { label: "Location", show: (r) => [r.area ?? r.city, r.state].filter(Boolean).join(", ") }, { label: "Type", show: (r) => r.category },
  { label: "Built-up", show: (r) => r.built_up_sqft != null && formatNumber(r.built_up_sqft, "sqft"), value: (r) => r.built_up_sqft }, { label: "Land", show: (r) => r.land_sqft != null && formatNumber(r.land_sqft, "sqft"), value: (r) => r.land_sqft },
  { label: "Bedrooms", show: (r) => r.bedrooms?.toString(), value: (r) => r.bedrooms }, { label: "Bathrooms", show: (r) => r.bathrooms?.toString(), value: (r) => r.bathrooms },
  { label: "Tenure", show: (r) => r.tenure }, { label: "Lot", show: (r) => [r.bumi_status, r.lot_position].filter(Boolean).join(", ") }, { label: "Renovation", show: (r) => r.renovation }, { label: "Furnishing", show: (r) => r.furnishing },
  { label: "Availability", show: (r) => r.availability }, { label: "Co-agency", show: (r) => r.coa_status },
];
