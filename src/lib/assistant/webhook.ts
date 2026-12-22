// Reads WhatsApp Cloud API webhooks. Pure. Only what the assistant needs is taken; groups, history and contact lists are never looked at.
import { createHmac, timingSafeEqual } from "node:crypto";

export type Inbound = {
  kind: "message"; number_id: string; message_id: string; contact: string; phone: string | null; name: string | null; at: string;
  text: string | null; media: string | null; ad: { id: string; headline: string | null; click_id: string | null } | null;
};
/** A message the owner typed in the WhatsApp Business app on the phone. */
export type Echo = { kind: "echo"; number_id: string; message_id: string; contact: string; phone: string | null; at: string; text: string | null };
export type Receipt = { kind: "receipt"; number_id: string; message_id: string; status: "sent" | "delivered" | "read" | "failed" };

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {});
const list = (v: unknown): Obj[] => (Array.isArray(v) ? v.map(obj) : []);
const str = (v: unknown, max = 200) => (typeof v === "string" && v.trim() ? v.slice(0, max) : null);
const time = (v: unknown) => { const n = Number(v); return new Date(Number.isFinite(n) && n > 0 && n < 1e11 ? n * 1000 : Date.now()).toISOString(); };

function textOf(m: Obj) {
  const i = obj(m.interactive);
  return str(obj(m.text).body, 4000) ?? str(obj(m.button).text) ?? str(obj(i.button_reply).title) ?? str(obj(i.list_reply).title);
}

export function readWebhook(body: unknown): (Inbound | Echo | Receipt)[] {
  const out: (Inbound | Echo | Receipt)[] = [];
  for (const { field, value } of list(obj(body).entry).flatMap((e) => list(e.changes))) {
    const v = obj(value), number_id = str(obj(v.metadata).phone_number_id);
    if (!number_id) continue;
    if (field === "smb_message_echoes") {
      for (const m of list(v.message_echoes ?? v.messages)) {
        const phone = str(m.to), contact = str(m.to_user_id) ?? phone, id = str(m.id);
        if (id && contact && !m.group_id && !["reaction", "revoke", "edit"].includes(String(m.type))) out.push({ kind: "echo", number_id, message_id: id, contact, phone, at: time(m.timestamp), text: textOf(m) });
      }
    } else if (field === "messages") {
      const contacts = list(v.contacts);
      for (const m of list(v.messages)) {
        const user = str(m.from_user_id), id = str(m.id), type = String(m.type);
        const who = contacts.find((c) => (c.wa_id && c.wa_id === m.from) || (c.user_id && c.user_id === user)) ?? {};
        const phone = str(m.from) ?? str(who.wa_id), contact = user ?? str(who.user_id) ?? phone;
        if (!id || !contact || m.group_id || type === "reaction") continue;
        const text = textOf(m), r = obj(m.referral), ad = r.source_type === "ad" ? str(r.source_id) : null;
        out.push({ kind: "message", number_id, message_id: id, contact, phone, name: str(obj(who.profile).name, 160), at: time(m.timestamp), text, media: text === null ? type : null,
          ad: ad ? { id: ad, headline: str(r.headline, 300), click_id: str(r.ctwa_clid, 1000) } : null });
      }
      for (const s of list(v.statuses)) {
        const id = str(s.id), status = s.status as Receipt["status"];
        if (id && ["sent", "delivered", "read", "failed"].includes(status)) out.push({ kind: "receipt", number_id, message_id: id, status });
      }
    }
  }
  return out;
}

export function validSignature(raw: string, header: string | null, appSecret: string) {
  const want = Buffer.from(`sha256=${createHmac("sha256", appSecret).update(raw).digest("hex")}`), got = Buffer.from(header ?? "");
  return want.length === got.length && timingSafeEqual(want, got);
}
