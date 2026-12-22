import { timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { after, type NextRequest } from "next/server";
import { askClaude } from "@/lib/assistant/ai";
import { sendTelegram } from "@/lib/assistant/notify";
import { promptVersion } from "@/lib/assistant/prompt";
import { alertText, handleEvent, type Deps } from "@/lib/assistant/run";
import { readWebhook, validSignature } from "@/lib/assistant/webhook";
import { sendText } from "@/lib/assistant/whatsapp";
import { supabaseEnv } from "@/lib/supabase/env";

export const maxDuration = 180; // the reply is written after WhatsApp has its answer
type Params = { params: Promise<{ secret: string }> };
class Refused extends Error {}

const same = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };

/** Meta asks once whether this address expects its messages. */
export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams, token = process.env.WHATSAPP_VERIFY_TOKEN;
  if (!token || q.get("hub.mode") !== "subscribe" || !same(q.get("hub.verify_token") ?? "", token)) return new Response(null, { status: 403 });
  return new Response(q.get("hub.challenge") ?? "", { headers: { "Content-Type": "text/plain" } });
}

/** WhatsApp delivers messages here. The secret in the address is checked inside the database before anything is read or saved. */
export async function POST(request: NextRequest, { params }: Params) {
  const { secret } = await params;
  if (!/^[0-9a-f]{64}$/.test(secret)) return new Response(null, { status: 404 });
  const raw = await request.text();
  if (raw.length > 1_000_000) return new Response(null, { status: 413 });
  const app = process.env.WHATSAPP_APP_SECRET;
  if (app && !validSignature(raw, request.headers.get("x-hub-signature-256"), app)) return new Response(null, { status: 401 });
  let events;
  try { events = readWebhook(JSON.parse(raw)); } catch { return new Response(null, { status: 400 }); }

  const { url, key } = supabaseEnv(), db = createClient(url, key, { auth: { persistSession: false } });
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL, origin = host ? `https://${host}` : request.nextUrl.origin;
  const rpc: Deps["rpc"] = async (fn, args) => {
    const { data, error } = await db.rpc(fn, { p_secret: secret, ...args });
    if (error?.code === "42501") throw new Refused();
    if (error) throw new Error(`${fn} ${error.code}`);
    return data;
  };
  const deps: Deps = {
    rpc, ask: askClaude, send: sendText, wait: (ms) => new Promise((done) => setTimeout(done, ms)),
    alert: async (chat, reasons) => {
      const who = (await rpc("assistant_alert_info", { p_chat: chat })) as { telegram: number | null; name: string | null; score: string | null };
      return who.telegram ? sendTelegram(who.telegram, alertText(who, reasons, `${origin}/assistant${chat ? `/${chat}` : ""}`)) : false;
    },
  };
  try {
    for (const e of events) {
      const next = await handleEvent(deps, e);
      if (next) after(() => next().catch((x) => console.error("[assistant] turn failed:", x instanceof Error ? x.message : "unknown")));
    }
  } catch (e) {
    if (e instanceof Refused) return new Response(null, { status: 401 });
    console.error("[assistant] not stored:", e instanceof Error ? e.message : "unknown");
    return new Response(null, { status: 500 }); // delivered again later; what was already stored is recognised
  }
  return Response.json({});
}
