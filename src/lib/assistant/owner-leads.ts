import { readSellerNote } from "./seller-intent.ts";
import { isoDay, normalizePhone } from "../format.ts";
import type { Database } from "../database.types";

type Chat = Pick<Database["public"]["Tables"]["assistant_chats"]["Row"],
  "id" | "name" | "phone" | "note" | "ad_id" | "created_at" | "stage" | "handler" | "facts">;
export type OwnerLead = ReturnType<typeof ownerLead>;
export function ownerLead(chat: Chat, due: string | null) {
  const facts = chat.facts && typeof chat.facts === "object" && !Array.isArray(chat.facts) ? chat.facts : {};
  const name = typeof facts.name === "string" ? facts.name.trim() : "";
  const location = typeof facts.location === "string" ? facts.location.trim() : "";
  // The seller form stores the area in note. A returning seller can add another area.
  const { area: note, ...intent } = readSellerNote(chat.note ?? "");
  const area = [...new Set([location, note].filter(Boolean))].join(" · ");
  return {
    id: chat.id, name: name || chat.name || "WhatsApp client", phone: chat.phone ?? "",
    area, ...intent, source: chat.ad_id === "page" ? "Website" : chat.ad_id === "manual" ? "Manual" : "WhatsApp",
    stage: chat.stage, created: chat.created_at, day: isoDay(chat.created_at),
    optedOut: chat.handler === "Opted Out", due, dueDay: due ? isoDay(due) : "",
  };
}

export const emptyFilters = { search: "", area: "", priority: "", role: "", creative: "", stage: "", source: "", due: "", from: "", to: "" };
export function matches(row: OwnerLead, filter: typeof emptyFilters, today: string) {
  const term = filter.search.trim().toLowerCase();
  const digits = normalizePhone(term);
  const phone = digits && normalizePhone(row.phone).includes(digits);
  return (!term || row.name.toLowerCase().includes(term) || !!phone)
    && row.area.toLowerCase().includes(filter.area.trim().toLowerCase())
    && (!filter.role || row.role === filter.role)
    && (!filter.priority || row.priority === filter.priority)
    && (!filter.creative || row.creative === filter.creative)
    && (!filter.stage || (filter.stage === "qualified" ? qualified(row) : row.stage === filter.stage))
    && (!filter.source || row.source === filter.source)
    && (!filter.from || row.day >= filter.from) && (!filter.to || row.day <= filter.to)
    && (!filter.due || (filter.due === "none" ? !row.due :
      !!row.due && (filter.due === "today" ? row.dueDay === today :
        filter.due === "late" ? row.dueDay < today : row.dueDay > today)));
}

export const qualified = (row: OwnerLead) =>
  ["Genuine", "Pending Inspection", "Available", "Closed / Booked"].includes(row.stage);

// Cost belongs to the whole website cohort. A table search must never reallocate spend.
export function websiteCost(rows: OwnerLead[], from: string, to: string, spend: string) {
  const web = rows.filter(r => r.source === "Website" && r.day >= from && r.day <= to);
  const good = web.filter(qualified).length;
  const valid = !!from && !!to && from <= to && /^\d+(\.\d{1,2})?$/.test(spend.trim()) && Number.isFinite(Number(spend));
  const unitCost = (n: number) => valid && n ? Number(spend) / n : null;
  return { count: web.length, good, perLead: unitCost(web.length), perGenuine: unitCost(good) };
}
