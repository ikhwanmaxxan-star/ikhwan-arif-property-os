// A live turn from webhook to sent reply. Everything outside comes in through Deps, so the tests can play it.
import { APP_VERSION, type Line } from "./prompt.ts";
import { EMPTY_FACTS, isOptOut, type Facts } from "./rules.ts";
import { answer, type Ask } from "./turn.ts";
import type { readWebhook } from "./webhook.ts";
import type { sendText } from "./whatsapp.ts";

export type Deps = {
  ask: Ask; send: typeof sendText; wait: (ms: number) => Promise<void>;
  alert: (chatId: string | null, reasons: string[]) => Promise<boolean>;
  rpc: (fn: string, args: Record<string, unknown>) => Promise<unknown>;
};
type Claim = { alert?: string; facts: Partial<Facts>; services: string; lines: Line[]; number_id: string; contact: string; phone: string | null };
type Saved = { send: boolean; stale?: boolean; message_id?: string | null };
type Received = { result: string; first?: boolean; chat_id?: string; message_id?: string; alert?: string | null };

const PAUSE = 6000; // people send several short messages in a row

export const alertText = (who: { name: string | null; score: string | null }, reasons: string[], link: string) =>
  ["Owner Assistant", who.name && `${who.name}${who.score ? ` (${who.score})` : ""}`, ...reasons, link].filter(Boolean).join("\n");

async function tell(deps: Deps, chatId: string | null, reasons: string[]) {
  if (!reasons.length) return;
  try { if (!(await deps.alert(chatId, reasons))) console.error("[assistant] alert not delivered"); } catch { console.error("[assistant] alert not delivered"); }
}

/** If anything breaks, the chat goes to Ikhwan: a client is never left waiting in silence. */
export async function runTurn(deps: Deps, chatId: string, messageId: string) {
  const at = { reason: "Could not write a reply" };
  try { await turn(deps, chatId, messageId, () => { at.reason = "A reply may not have been sent"; }); } catch (e) {
    console.error("[assistant] turn failed:", e instanceof Error ? e.message : "unknown");
    try { await deps.rpc("assistant_trouble", { p_chat: chatId, p_reason: at.reason }); } catch { console.error("[assistant] chat not handed over"); }
    await tell(deps, chatId, [at.reason]);
  }
}

async function turn(deps: Deps, chatId: string, messageId: string, sending: () => void) {
  await deps.wait(PAUSE);
  const at = { p_chat: chatId, p_message: messageId };
  const c = (await deps.rpc("assistant_claim", { ...at, p_version: APP_VERSION })) as Claim | null;
  if (!c) return;
  if (c.alert) return tell(deps, chatId, [c.alert]);
  const a = await answer(deps.ask, c.lines, { ...EMPTY_FACTS, ...c.facts, phone: c.facts.phone ?? c.phone }, c.services);
  // The number WhatsApp gave is kept on the chat, not among the things the client said
  const facts = { ...a.facts, phone: a.facts.phone === c.phone ? null : a.facts.phone };
  const saved = (await deps.rpc("assistant_save_turn", { ...at, p_turn: { reply: a.reply, facts, score: a.score, stop: a.step.stop, opt_out: a.step.optOut, alerts: a.step.alerts } })) as Saved;
  const told = saved.stale ? undefined : tell(deps, chatId, a.step.alerts);
  if (saved.send && saved.message_id && a.reply) {
    sending();
    const r = await deps.send(c.number_id, c.contact, c.phone, a.reply);
    await deps.rpc("assistant_mark", { p_message: saved.message_id, p_state: r.ok ? "Sent" : r.unknown ? "Unknown" : "Failed", p_wa_id: r.ok ? r.wa_id : null });
    if (!r.ok) await tell(deps, chatId, ["A reply may not have been sent"]);
  }
  await told;
}

/** Stores one event. What is left to do, if anything, runs after WhatsApp has been answered. */
export async function handleEvent(deps: Deps, event: ReturnType<typeof readWebhook>[number]): Promise<(() => Promise<void>) | null> {
  const p_event = event.kind === "message" ? { ...event, opt_out: isOptOut(event.text ?? "") } : event;
  const r = (await deps.rpc("assistant_receive", { p_event })) as Received;
  if (r.alert) return () => tell(deps, r.chat_id ?? null, [r.alert!]);
  if (r.result === "new_ad" && r.first) return () => tell(deps, null, ["A new ad brought a lead. Mark the ad as an owner ad or ignore it."]);
  if (r.result === "stored" && r.chat_id && r.message_id) return () => runTurn(deps, r.chat_id!, r.message_id!);
  return null;
}
