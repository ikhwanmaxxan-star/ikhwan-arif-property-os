"use server";

import { createHash, randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { requireUser } from "@/lib/supabase/server";
import type { Result } from "@/lib/types";
import { uuid } from "@/lib/validation";
import { cleaningPhotos, dbFail, fail, invalid } from "./helpers";

const PAGE = "/master/telegram";
const tokenSchema = z.object({ token: z.string().trim().regex(/^\d{5,20}:[\w-]{30,100}$/, "This is not a bot token. Copy the whole line from BotFather.") });

/** The token is part of the address, so failures are never logged or passed on as they are. */
async function telegram<T>(token: string, method: string, body: object = {}): Promise<T | null> {
  try {
    const r = await fetch(`${process.env.TELEGRAM_API_URL ?? "https://api.telegram.org"}/bot${token}/${method}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(15_000), cache: "no-store",
    });
    const j = (await r.json()) as { ok: boolean; result: T };
    return j.ok ? j.result : null;
  } catch { return null; }
}

export async function connectBot(input: unknown): Promise<Result> {
  const p = tokenSchema.safeParse(input);
  if (!p.success) return invalid(p.error);
  const { supabase } = await requireUser();
  const me = await telegram<{ username: string }>(p.data.token, "getMe");
  if (!me) return fail("Telegram did not accept this token. Copy it again from BotFather.", { token: "Not accepted by Telegram" });
  const secret = randomBytes(32).toString("hex");
  const { data, error } = await supabase.from("telegram_bots")
    .insert({ username: me.username, secret_hash: createHash("sha256").update(secret).digest("hex"), link_code: randomBytes(16).toString("hex") }).select("id").single();
  if (error) return error.code === "23505" ? fail("A bot is already connected. Disconnect it first.") : dbFail("connectBot", error);
  // The public address: previews of the app are not reachable from outside
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL ?? (await headers()).get("host");
  const done = await telegram(p.data.token, "setWebhook", {
    url: `${/^(localhost|127\.)/.test(host ?? "") ? "http" : "https"}://${host}/api/telegram/${data.id}`, secret_token: secret, drop_pending_updates: true, max_connections: 5,
    allowed_updates: ["message", "edited_message", "channel_post", "edited_channel_post", "my_chat_member"],
  });
  if (!done) {
    await supabase.from("telegram_bots").delete().eq("id", data.id);
    return fail("Telegram could not connect to this app. Please try again.");
  }
  revalidatePath(PAGE);
  return { ok: true, data: undefined };
}

export async function disconnectBot(id: string): Promise<Result> {
  if (!uuid.safeParse(id).success) return fail("Bot not found.");
  const { supabase } = await requireUser();
  const { error } = await supabase.from("telegram_bots").delete().eq("id", id);
  if (error) return dbFail("disconnectBot", error);
  revalidatePath(PAGE);
  return { ok: true, data: undefined };
}

const allowSchema = z.object({ allowed_by: z.string().trim().min(2, "Write who agreed").max(160), agreed: z.literal("on", { error: "Tick this first" }) });
export async function allowChannel(id: string, input: unknown): Promise<Result> {
  const p = allowSchema.safeParse(input);
  if (!uuid.safeParse(id).success) return fail("Channel not found.");
  if (!p.success) return invalid(p.error);
  const { supabase } = await requireUser();
  const today = new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10);
  const { error } = await supabase.from("telegram_channels").update({ status: "Allowed", allowed_by: p.data.allowed_by, allowed_on: today }).eq("id", id).in("status", ["Waiting", "Paused"]).select("id").single();
  if (error) return dbFail("allowChannel", error);
  revalidatePath(PAGE);
  return { ok: true, data: undefined };
}

export async function pauseChannel(id: string): Promise<Result> {
  if (!uuid.safeParse(id).success) return fail("Channel not found.");
  const { supabase } = await requireUser();
  const { error } = await supabase.from("telegram_channels").update({ status: "Paused" }).eq("id", id).eq("status", "Allowed");
  if (error) return dbFail("pauseChannel", error);
  revalidatePath(PAGE);
  return { ok: true, data: undefined };
}

/** For when a channel's admin takes the permission back: removes the channel and everything saved from it. */
export async function forgetChannel(id: string): Promise<Result> {
  if (!uuid.safeParse(id).success) return fail("Channel not found.");
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("telegram_channels").update({ status: "Paused" }).eq("id", id).select("import_id").single();
  if (error) return dbFail("forgetChannel", error);
  const undo = data.import_id ? await cleaningPhotos(supabase, "import_id", data.import_id, () => supabase.rpc("undo_import", { p_job: data.import_id! })) : null;
  if (undo?.error) return dbFail("forgetChannel", undo.error);
  const gone = await supabase.from("telegram_channels").delete().eq("id", id);
  if (gone.error) return dbFail("forgetChannel", gone.error);
  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}
