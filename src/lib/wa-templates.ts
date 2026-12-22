import { reqText, REQ_LABEL, type Criteria } from "./buyer.ts";
import { formatRM } from "./format.ts";

// Editable WhatsApp messages. The app fills in the blanks and opens WhatsApp; the user presses send.
export const WA_DEFAULTS = {
  wa_listing: "Hi, nak semak listing ni masih available?\nBoleh co-agency?\n\n{property}\n{price}\n{link}\n\n{me}",
  wa_buyer: "Hi, masih mencari rumah berdasarkan WTB ni?\nSaya ada jumpa potential matching listing.\n\n{requirement}\n\n{me}",
} as const;
export type WaKind = keyof typeof WA_DEFAULTS;
export const WA_BLANKS: Record<WaKind, string[]> = { wa_listing: ["{property}", "{price}", "{area}", "{link}", "{me}"], wa_buyer: ["{requirement}", "{link}", "{me}"] };

/** A blank with nothing to put in it disappears with its line. */
export function fillWa(template: string, values: Record<string, string | null | undefined>) {
  return template.split("\n").flatMap((line) => {
    const out = line.replace(/\{(\w+)\}/g, (all, k: string) => (k in values ? (values[k] ?? "") : all));
    return line !== out && !out.trim() ? [] : [out];
  }).join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

/** What another agent's buyer asked for, in one short block. Nothing about the matching property is included. */
export const requirementText = (c: Criteria) => c.reqs.filter((r) => r.level === "must").slice(0, 8)
  .map((r) => `${REQ_LABEL[r.key].replace(", at least", "")}: ${r.key === "price_max" ? formatRM(r.value as number) : reqText(r)}`).join("\n");
