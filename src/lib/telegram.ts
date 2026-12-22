// Reads one update from the owner's own bot. Pure and rule-based: no message goes to any AI service.
// Groups, other people's private chats, protected posts and posts re-shared from another channel are ignored.
import { draftsFromMessage, type Draft } from "./import.ts";

type Chat = { id: number; type: string; title?: string; username?: string };
type Message = {
  message_id: number; date: number; chat: Chat; from?: { id: number }; text?: string; caption?: string; media_group_id?: string; has_protected_content?: boolean;
  forward_origin?: { type: string; date: number; chat?: Chat; message_id?: number };
};
export type Update = {
  message?: Message; edited_message?: Message; channel_post?: Message; edited_channel_post?: Message;
  my_chat_member?: { chat: Chat; new_chat_member?: { status?: string } };
};
export type TelegramEvent =
  | { type: "start"; chat_id: number; code: string }
  | { type: "member"; chat_id: number; title?: string; username?: string; active: boolean }
  | { type: "post"; chat_id: number; title?: string; username?: string; drafts: Draft[] }
  | { type: "forward"; chat_id: number; drafts: Draft[]; album: boolean };

const klDate = (seconds: number) => new Date((seconds + 8 * 3600) * 1000).toISOString().slice(0, 10);
const postUrl = (c: Chat, id: number) => (c.username ? `https://t.me/${c.username}/${id}` : `https://t.me/c/${String(c.id).replace(/^-100/, "")}/${id}`);

/** The key follows the message, so an edited price updates the listing instead of adding another. */
function read(text: string, date: number, from?: { chat: Chat; id: number }): Draft[] {
  const drafts = draftsFromMessage(text, { posted_on: klDate(date), source_channel: from?.chat.title?.slice(0, 160) }).slice(0, 50);
  if (from) {
    const url = postUrl(from.chat, from.id);
    drafts.forEach((d, i) => { d.fields.source_url = url; d.fields.source_key = `u:${url.toLowerCase()}${i ? `#${i + 1}` : ""}`; });
  }
  return drafts;
}

export function readUpdate(u: Update): TelegramEvent | null {
  const member = u.my_chat_member;
  if (member) {
    const { chat } = member;
    return chat?.type === "channel" ? { type: "member", chat_id: chat.id, title: chat.title, username: chat.username, active: member.new_chat_member?.status === "administrator" } : null;
  }
  const post = u.channel_post ?? u.edited_channel_post;
  if (post) {
    const { chat } = post, text = post.text ?? post.caption;
    const reshared = post.forward_origin && post.forward_origin.chat?.id !== chat.id; // that channel's owner has not agreed
    if (chat?.type !== "channel" || !text || post.has_protected_content || reshared) return null;
    const drafts = read(text, post.date, { chat, id: post.message_id })
      .map((d) => (d.error || ((d.fields.asking_price || d.fields.rental_price) && (d.fields.category || d.fields.area || d.fields.city || d.fields.project_name)) ? d : { ...d, error: "Does not look like a listing" }));
    return { type: "post", chat_id: chat.id, title: chat.title, username: chat.username, drafts };
  }
  const m = u.message ?? u.edited_message;
  if (m?.chat?.type !== "private") return null;
  const text = m.text ?? m.caption ?? "";
  const start = /^\/start(?:\s+([\w-]{1,64}))?\s*$/.exec(text);
  if (start) return { type: "start", chat_id: m.chat.id, code: start[1] ?? "" };
  const o = m.forward_origin;
  const from = o?.type === "channel" && o.chat && o.message_id ? { chat: o.chat, id: o.message_id } : undefined;
  return { type: "forward", chat_id: m.chat.id, album: Boolean(m.media_group_id), drafts: text && !text.startsWith("/") ? read(text, o?.date ?? m.date, from) : [] };
}
