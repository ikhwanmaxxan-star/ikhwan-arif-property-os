// What the owner's pages say about a chat. Pure.
import type { Facts } from "./rules.ts";

type Chat = { handler: string; handler_reason: string | null; appointment: string };
type Message = { author: string; state: string; at: string };

/** Why this chat needs Ikhwan now, or null. */
export function needsYou(chat: Chat, messages: Message[], now = Date.now()): string | null {
  if (chat.handler === "Opted Out") return null;
  if (messages.some((m) => m.state === "Draft")) return "Reply to approve";
  const last = messages.filter((m) => m.state !== "Rejected").sort((a, b) => a.at.localeCompare(b.at)).at(-1);
  if (last && last.author !== "Client" && (last.state === "Unknown" || last.state === "Failed")) return "A reply may not have been sent";
  if (last?.state === "Sending" && now - Date.parse(last.at) > 300_000) return "A reply may not have been sent"; // the server stopped half-way
  // Handed over: only Ikhwan's own words settle it, not the assistant's "he will contact you"
  if (chat.handler === "Human" && last && last.author !== "Ikhwan") return !chat.handler_reason || chat.handler_reason.startsWith("You ") ? "Waiting for your reply" : chat.handler_reason;
  if (last?.author === "Client" && now - Date.parse(last.at) > 120_000) return "Waiting for a reply";
  return chat.appointment === "Proposed" ? "Meeting to confirm" : null;
}

export function scoreReason(f: Pick<Facts, "ownership" | "timeline" | "wants_consultation">) {
  if (f.ownership !== "owner" && f.ownership !== "family") return f.ownership === "unknown" ? "Ownership is not confirmed yet" : `Not an owner: ${f.ownership}`;
  return [f.ownership === "owner" ? "Confirmed owner" : "Family of the owner", f.timeline ? `wants to sell: ${f.timeline}` : "no timeline yet",
    f.wants_consultation ? "wants a consultation" : f.wants_consultation === false ? "declined a consultation" : "no consultation agreed yet"].join(", ");
}

/** A first wording for the message that confirms a meeting; Ikhwan edits and sends it himself. */
export const confirmText = (when: string, said: string[]) =>
  /\b(saya|nak|boleh|rumah|ya|tak|esok|jumpa|jual|dan|di)\b/i.test(said.join(" "))
    ? `Baik, janji temu dengan Ikhwan Arif disahkan pada ${when}. Kalau perlu tukar masa, beritahu saja di sini ya.`
    : `Your meeting with Ikhwan Arif is confirmed for ${when}. If you need another time, just reply here.`;
