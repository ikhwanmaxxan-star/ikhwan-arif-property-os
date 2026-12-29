// The owner's own Telegram sign-in, kept in this browser only. Nothing here goes to the app's server.
// It searches when the owner presses Search, in channels and groups only: private chats are never requested.
import type { BaseTelegramClient } from "@mtcute/web";
import type { LiveMessage } from "./telegram-live";

// Each HartaOS account has its own connection, so people who share a computer never search with someone else's Telegram.
// The owner's names have no suffix.
let KEY = "hartaos-telegram-app", STORE = "hartaos-telegram", scoped = "";
export async function forAccount(id: string) {
  if (id === scoped) return;
  const old = client;
  scoped = id; client = null;
  KEY = `hartaos-telegram-app${id && `-${id}`}`; STORE = `hartaos-telegram${id && `-${id}`}`;
  await old?.destroy().catch(() => {});
}
export type AppKeys = { id: number; hash: string };
export type Cursor = { rate: number; id: number; peer: unknown } | null;
export type Page = { messages: LiveMessage[]; next: Cursor };

export const readKeys = (): AppKeys | null => { try { return JSON.parse(localStorage.getItem(KEY) ?? "null"); } catch { return null; } };
export const saveKeys = (k: AppKeys) => localStorage.setItem(KEY, JSON.stringify(k));

let client: BaseTelegramClient | null = null;
const lib = () => import("@mtcute/web");
const auth = () => import("@mtcute/web/methods.js");

async function open() {
  if (client) return client;
  const keys = readKeys();
  if (!keys) throw new Error("API_ID_INVALID");
  const { BaseTelegramClient, WebCryptoProvider } = await lib();
  return (client ??= new BaseTelegramClient({
    apiId: keys.id, apiHash: keys.hash, storage: STORE, updates: false, crypto: new WebCryptoProvider({ wasmInput: "/mtcute.wasm" }),
    initConnectionOptions: { deviceModel: "HartaOS search", appVersion: "1.0" },
  }));
}

const TEXT: [RegExp, string][] = [
  [/API_ID|API_HASH/, "Telegram does not accept this App ID or App hash. Check both and try again."],
  [/PHONE_NUMBER_INVALID/, "Telegram does not know this phone number. Start with +60."],
  [/PHONE_NUMBER_BANNED/, "Telegram has blocked this phone number."],
  [/PHONE_CODE_EXPIRED/, "This code has expired. Ask for a new one."],
  [/PHONE_CODE/, "The code is wrong. Check it in your Telegram app."],
  [/PASSWORD_HASH_INVALID/, "The password is wrong."],
  [/AUTH_KEY|SESSION_(REVOKED|EXPIRED)|USER_DEACTIVATED/, "You are signed out of Telegram. Sign in again."],
  [/CHANNEL_|USERNAME_/, "Your channel was not found in Telegram. Check that it is public and still has the same link."],
  [/TIMEOUT|network|connect/i, "Telegram could not be reached. Check your internet and try again."],
];
export class TelegramProblem extends Error {
  code: string;
  wait: number;
  constructor(e: unknown) {
    const x = e as { text?: string; message?: string; seconds?: number }, code = x?.text ?? x?.message ?? "";
    const wait = /FLOOD/.test(code) ? x.seconds ?? Number(/\d+/.exec(code)?.[0] ?? 60) : 0;
    super(wait ? `Telegram asks you to wait ${wait > 90 ? `${Math.ceil(wait / 60)} minutes` : `${wait} seconds`} before trying again.` : TEXT.find(([re]) => re.test(code))?.[1] ?? "Telegram did not accept this. Try again.");
    this.code = code; this.wait = wait;
  }
}
/** The library keeps trying for ever when it is offline, so every request has a limit. */
async function run<T>(work: () => Promise<T>, seconds = 30): Promise<T> {
  let t: ReturnType<typeof setTimeout> | undefined;
  try { return await Promise.race([work(), new Promise<never>((_, no) => { t = setTimeout(() => no(new Error("TIMEOUT")), seconds * 1000); })]); }
  catch (e) { throw new TelegramProblem(e); } finally { clearTimeout(t); }
}

/** The signed-in person's name, or null when a sign-in is needed. */
export async function whoAmI(): Promise<string | null> {
  try { return await run(async () => (await (await auth()).getMe(await open())).displayName); }
  catch (e) { if (/AUTH_KEY|SESSION|USER_DEACTIVATED/.test((e as TelegramProblem).code)) return null; throw e; }
}
export const askCode = (phone: string) => run(async () => { const r = await (await auth()).sendCode(await open(), { phone }); return "phoneCodeHash" in r ? r.phoneCodeHash : null; });
/** True when signed in, false when the account also has a password. */
export const enterCode = (phone: string, phoneCodeHash: string, phoneCode: string) => run(async () => {
  try { await (await auth()).signIn(await open(), { phone, phoneCodeHash, phoneCode }); return true; }
  catch (e) { if ((e as { text?: string }).text === "SESSION_PASSWORD_NEEDED") return false; throw e; }
});
export const enterPassword = (password: string) => run(async () => { await (await auth()).checkPassword(await open(), password); });

/** Ends the sign-in at Telegram and removes it from this browser. */
export async function disconnect() {
  try { await run(async () => { await (await auth()).logOut(await open()); }, 10); }
  finally {
    await client?.destroy().catch(() => {});
    client = null;
    localStorage.removeItem(KEY);
    indexedDB.deleteDatabase(STORE);
  }
}
/** Another App ID needs a fresh connection. */
export async function changeKeys(k: AppKeys) { await client?.destroy().catch(() => {}); client = null; saveKeys(k); }

export const search = (q: string, where: "channels" | "groups", since: number, from: Cursor): Promise<Page> => run(async () => {
  const c = await open();
  const r = await c.call({
    _: "messages.searchGlobal", broadcastsOnly: where === "channels", groupsOnly: where === "groups", q, filter: { _: "inputMessagesFilterEmpty" }, minDate: since, maxDate: 0,
    offsetRate: from?.rate ?? 0, offsetPeer: (from?.peer as { _: "inputPeerEmpty" }) ?? { _: "inputPeerEmpty" }, offsetId: from?.id ?? 0, limit: 100,
  });
  if (r._ === "messages.messagesNotModified") return { messages: [], next: null };
  const chats = new Map(r.chats.map((x) => [x.id, x]));
  const messages: LiveMessage[] = [];
  for (const m of r.messages) {
    if (m._ !== "message" || !m.message || m.peerId._ === "peerUser") continue;
    const id = m.peerId._ === "peerChannel" ? m.peerId.channelId : m.peerId.chatId, chat = chats.get(id);
    if (!chat || !("title" in chat)) continue;
    const channel = chat._ === "channel" ? chat : null;
    messages.push({ id: m.id, date: m.date, text: m.message, chat: { id, title: chat.title, username: channel?.username ?? channel?.usernames?.find((u) => u.active)?.username, group: !channel?.broadcast, linkable: Boolean(channel) } });
  }
  const last = r.messages.at(-1);
  let next: Cursor = null;
  if (r._ === "messages.messagesSlice" && last && "peerId" in last && last.peerId && last.peerId._ !== "peerUser") {
    const id = last.peerId._ === "peerChannel" ? last.peerId.channelId : last.peerId.chatId, chat = chats.get(id);
    const peer = last.peerId._ === "peerChat" ? { _: "inputPeerChat", chatId: id } : chat?._ === "channel" && chat.accessHash ? { _: "inputPeerChannel", channelId: id, accessHash: chat.accessHash } : null;
    if (peer) next = { rate: r.nextRate ?? ("date" in last ? last.date : 0), id: last.id, peer };
  }
  return { messages, next };
});

type Size = { _: string; type?: string; w?: number; h?: number; size?: number; sizes?: number[] };
/** Where Telegram keeps a photo. It works for a short while after the post was read. */
export type PhotoRef = { id: unknown; accessHash: unknown; fileReference: Uint8Array; dcId: number; sizes: Size[] };
export type Post = { id: number; date: number; text: string; forwarded: boolean; reply?: number; album?: string; photo?: PhotoRef };
export type OwnChannel = { title: string; peer: { channelId: number; accessHash: unknown } };
/** Telegram asks for a short pause now and then while a long history is read. */
async function patient<T>(work: () => Promise<T>): Promise<T> {
  for (let tries = 0; ; tries++) {
    try { return await run(work); }
    catch (e) {
      const p = e as TelegramProblem, wait = /FLOOD/.test(p.code) ? p.wait : /TIMEOUT|network|connect/i.test(p.code) ? 2 : 0;
      if (!wait || wait > 60 || tries >= 4) throw e;
      await new Promise((r) => setTimeout(r, wait * 1000 + 500));
    }
  }
}
type Raw = { _: string; id: number; date?: number; message?: string; fwdFrom?: { fromId?: { _: string; channelId?: number }; fromName?: string }; replyTo?: { _: string; replyToMsgId?: number; replyToPeerId?: { channelId?: number } }; groupedId?: { toString(): string }; media?: { _: string; photo?: { _: string } & PhotoRef } };
const posts = (list: unknown[], channel: number): Post[] => (list as Raw[]).flatMap((m) => (m._ === "message" ? [{ id: m.id, date: m.date ?? 0, text: m.message ?? "", forwarded: Boolean(m.fwdFrom) && m.fwdFrom?.fromId?.channelId !== channel,
  reply: m.replyTo?._ === "messageReplyHeader" && (!m.replyTo.replyToPeerId || m.replyTo.replyToPeerId.channelId === channel) ? m.replyTo.replyToMsgId : undefined, album: m.groupedId?.toString(),
  photo: m.media?._ === "messageMediaPhoto" && m.media.photo?._ === "photo" ? m.media.photo : undefined }] : []));

export const findChannel = (username: string): Promise<OwnChannel> => patient(async () => {
  const r = await (await open()).call({ _: "contacts.resolveUsername", username });
  const chat = r.chats.find((x) => x._ === "channel" && r.peer._ === "peerChannel" && x.id === r.peer.channelId);
  if (chat?._ !== "channel" || !chat.accessHash) throw new Error("CHANNEL_INVALID");
  return { title: chat.title, peer: { channelId: chat.id, accessHash: chat.accessHash } };
});
/** One page of the channel's own posts, newest first: older than `before` (0 for the newest) and newer than `after`. */
export const history = (c: OwnChannel, before: number, after: number): Promise<{ posts: Post[]; lowest: number; total: number }> => patient(async () => {
  const r = await (await open()).call({ _: "messages.getHistory", peer: { _: "inputPeerChannel", ...c.peer } as never, offsetId: before, offsetDate: 0, addOffset: 0, limit: 100, maxId: 0, minId: after, hash: (await import("@mtcute/web")).Long.ZERO });
  if (r._ === "messages.messagesNotModified") return { posts: [], lowest: 0, total: 0 };
  return { posts: posts(r.messages, c.peer.channelId), lowest: r.messages.length ? Math.min(...r.messages.map((m) => m.id)) : 0, total: "count" in r ? r.count : r.messages.length };
});
/** The same posts as they read now. Those that are missing from the answer were deleted. */
export const reread = (c: OwnChannel, ids: number[]): Promise<Post[]> => patient(async () => {
  const r = await (await open()).call({ _: "channels.getMessages", channel: { _: "inputChannel", ...c.peer } as never, id: ids.map((id) => ({ _: "inputMessageID" as const, id })) });
  return r._ === "messages.messagesNotModified" ? ids.map((id) => ({ id, date: 0, text: "", forwarded: false })) : posts(r.messages, c.peer.channelId);
});

/** Downloads one photo, about 800 pixels wide: enough for a card and a listing page. */
export const downloadPhoto = (p: PhotoRef): Promise<Uint8Array> => patient(async () => {
  const side = (s: Size) => Math.max(s.w ?? 0, s.h ?? 0);
  const sizes = p.sizes.filter((s) => s._ === "photoSize" || s._ === "photoSizeProgressive").sort((a, b) => side(a) - side(b));
  const s = sizes.find((x) => side(x) >= 800) ?? sizes.at(-1);
  if (!s?.type) throw new Error("PHOTO_EMPTY");
  return (await auth()).downloadAsBuffer(await open(), { _: "inputPhotoFileLocation", id: p.id, accessHash: p.accessHash, fileReference: p.fileReference, thumbSize: s.type } as never, { dcId: p.dcId, fileSize: s.size ?? s.sizes?.at(-1) });
});
