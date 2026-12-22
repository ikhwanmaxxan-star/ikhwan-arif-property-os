import { createClient } from "@supabase/supabase-js";
import type { NextRequest } from "next/server";
import type { Database, Json } from "@/lib/database.types";
import { checkRows } from "@/lib/import-check";
import { supabaseEnv } from "@/lib/supabase/env";
import { readUpdate, type Update } from "@/lib/telegram";
import { uuid } from "@/lib/validation";

type Saved = { result: string; added?: number; updated?: number; repeated?: number; listings?: { id: string; code: string; title: string }[] };

/** Telegram delivers messages here. The secret header is checked inside the database before anything is read or saved. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ bot: string }> }) {
  const { bot } = await params;
  const secret = request.headers.get("x-telegram-bot-api-secret-token");
  if (!secret || secret.length > 256 || !uuid.safeParse(bot).success) return new Response(null, { status: 404 });
  const body = await request.text();
  if (body.length > 200_000) return new Response(null, { status: 413 });
  let event;
  try { event = readUpdate(JSON.parse(body) as Update); } catch { return new Response(null, { status: 400 }); }
  if (!event) return Response.json({});

  let payload: { [k: string]: Json | undefined }, reasons: string[] = [];
  if ("drafts" in event) {
    const { drafts, ...rest } = event;
    const { good, rejected } = checkRows(drafts.filter((d) => !d.error).map((d) => ({ row: d.row, review: d.review.join("\n"), fields: d.fields })));
    reasons = [...drafts.flatMap((d) => d.error ?? []), ...rejected.map((r) => r.reason)];
    payload = { ...rest, rows: good, failed: reasons.length };
  } else payload = event;

  const { url, key } = supabaseEnv();
  const { data, error } = await createClient<Database>(url, key, { auth: { persistSession: false } }).rpc("telegram_receive", { p_bot: bot, p_secret: secret, p_event: payload });
  if (error) {
    if (error.code === "42501") return new Response(null, { status: 401 });
    console.error("[telegram]", error.code, error.message);
    if (!/^2[23]/.test(error.code)) return new Response(null, { status: 500 }); // Telegram sends it again later
  }
  if (event.type !== "forward" && event.type !== "start") return Response.json({});

  const r = data as unknown as Saved | null;
  const reply = (text: string) => Response.json({ method: "sendMessage", chat_id: event.chat_id, text, link_preview_options: { is_disabled: true } });
  if (!r) return reply("This listing could not be saved. Add it in the app instead.");
  if (r.result === "stranger") return reply("This is a private bot.");
  if (r.result === "linked") return reply("Linked. Forward a listing to me and it goes into your Master List.\n\nOnly forward listings you are allowed to keep.");
  if (event.type === "forward" && !event.drafts.length) return event.album ? Response.json({}) : reply("There is no listing text in this message. Forward the one with the property details.");
  const lines = (r.listings ?? []).slice(0, 10).map((l) => `${l.code} ${l.title}\n${request.nextUrl.origin}/master/${l.id}`);
  const count = [r.added && `${r.added} saved`, r.updated && `${r.updated} price or status updated`, r.repeated && `${r.repeated} already in your list`, reasons.length && `${reasons.length} not saved: ${[...new Set(reasons)].slice(0, 3).join(", ")}`].filter(Boolean).join("\n");
  return reply([count, ...lines].join("\n\n"));
}
