import type { Json } from "@/lib/database.types";
import { masterSchema } from "@/lib/validation";

/** The last check before saving, for every way a listing can come in. */
export function checkRows(rows: { row: number; review: string; fields: Record<string, string> }[]) {
  const good: { [k: string]: Json }[] = [];
  const rejected: { row: number; reason: string }[] = [];
  for (const { row, fields, review } of rows) {
    const p = masterSchema.safeParse({ coa_status: "Unknown", ad_permission: "Unknown", availability: "Unverified", ...fields });
    const key = fields.source_key;
    if (p.success && key && key.length <= 600) good.push({ ...p.data, source_key: key, offer: fields.offer === "Auction" || fields.offer === "New Project" ? fields.offer : null, review_note: review.trim().slice(0, 2000) || null });
    else rejected.push({ row, reason: p.success ? "The row could not be identified" : `${p.error.issues[0].path.join(" ").replace(/_/g, " ")}: ${p.error.issues[0].message}` });
  }
  return { good, rejected };
}
