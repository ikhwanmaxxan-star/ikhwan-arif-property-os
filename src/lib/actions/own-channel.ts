"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { checkRows } from "@/lib/import-check";
import { mark, type Known } from "@/lib/own-channel";
import { getProfile, requireUser } from "@/lib/supabase/server";
import type { Result } from "@/lib/types";
import { uuid } from "@/lib/validation";
import { dbFail, fail } from "./helpers";

const refresh = (): Result => { revalidatePath("/", "layout"); return { ok: true, data: undefined }; };

/** The owner says which channel is theirs. Only that channel is read, and only it is shown to agents. */
export async function setOwnChannel(id: string): Promise<Result> {
  if (!uuid.safeParse(id).success) return fail("Channel not found.");
  const { supabase } = await requireUser();
  const { error } = await supabase.from("telegram_channels").update({ own: true }).eq("id", id).eq("status", "Allowed").not("username", "is", null).select("id").single();
  return error ? dbFail("setOwnChannel", error) : refresh();
}

export type SyncStart = { title: string; username: string; readTo: number; readFrom: number | null; known: Known };
export async function startSync(id: string): Promise<Result<SyncStart>> {
  if (!uuid.safeParse(id).success) return fail("Channel not found.");
  if ((await getProfile()).demo_mode) return fail("Return to Live Mode first.");
  const { supabase } = await requireUser();
  const { data: c, error } = await supabase.from("telegram_channels").select("title, username, read_to, read_from").eq("id", id).eq("own", true).single();
  if (error) return dbFail("startSync", error);
  if (!c.username) return fail("Your channel needs a public link.");
  const known: Known = {}, prefix = `u:https://t.me/${c.username.toLowerCase().replace(/[%_\\]/g, "\\$&")}/%`;
  for (let from = 0; ; from += 1000) {
    const { data, error: e } = await supabase.from("master_listings").select("source_key, description, post_status, post_price").like("source_key", prefix).order("id").range(from, from + 999);
    if (e) return dbFail("startSync", e);
    for (const r of data) known[r.source_key!] = mark(r.description ?? "", r.post_status, r.post_price);
    if (data.length < 1000) break;
  }
  return { ok: true, data: { title: c.title, username: c.username, readTo: c.read_to, readFrom: c.read_from, known } };
}

const id = z.number().int().min(0).max(1e12);
const batch = z.object({
  rows: z.array(z.object({ row: id, review: z.string().max(4000), fields: z.record(z.string(), z.string().max(8000)) })).max(200), gone: z.array(id).max(1000), to: id, from: id.nullable(),
});
export type SyncSaved = { added: number; changed: number; gone: number };
/** Every row is checked again here. Safe to repeat. */
export async function saveSync(channel: string, input: z.input<typeof batch>): Promise<Result<SyncSaved>> {
  const b = batch.safeParse(input);
  if (!uuid.safeParse(channel).success || !b.success) return fail("These posts could not be read.");
  const { supabase } = await requireUser();
  const { good } = checkRows(b.data.rows);
  const { data, error } = await supabase.rpc("sync_channel", { p_channel: channel, p_rows: good, p_gone: b.data.gone, p_to: b.data.to, p_from: b.data.from as number });
  return error ? dbFail("saveSync", error) : { ok: true, data: data as SyncSaved };
}
export type PhotoTodo = { listing: string; post: number };
/** Listings of the channel that are still on offer and have no photo yet: available ones first, then the newest. */
export async function photoTodo(id: string): Promise<Result<PhotoTodo[]>> {
  if (!uuid.safeParse(id).success) return fail("Channel not found.");
  if ((await getProfile()).demo_mode) return { ok: true, data: [] };
  const { supabase } = await requireUser();
  const { data: c, error } = await supabase.from("telegram_channels").select("username").eq("id", id).eq("own", true).single();
  if (error) return dbFail("photoTodo", error);
  if (!c.username) return fail("Your channel needs a public link.");
  const prefix = `u:https://t.me/${c.username.toLowerCase().replace(/[%_\\]/g, "\\$&")}/%`, all = [];
  for (let from = 0; ; from += 1000) {
    const { data, error: e } = await supabase.from("master_listings").select("id, source_key, availability, archived, property_id, master_photos(id)").like("source_key", prefix).order("id").range(from, from + 999);
    if (e) return dbFail("photoTodo", e);
    all.push(...data);
    if (data.length < 1000) break;
  }
  const rows = all.map((r) => ({ ...r, post: Number(/\/(\d+)(?:#\d+)?$/.exec(r.source_key!)?.[1]) })), times = new Map<number, number>();
  for (const r of rows) times.set(r.post, (times.get(r.post) ?? 0) + 1);
  // One post with several homes does not say which photo is whose
  return { ok: true, data: rows.filter((r) => r.post > 0 && times.get(r.post) === 1 && !r.archived && !r.property_id && !r.master_photos.length && !["Sold", "Rented", "Withdrawn"].includes(r.availability))
    .sort((a, b) => Number(b.availability === "Available") - Number(a.availability === "Available") || b.post - a.post).map((r) => ({ listing: r.id, post: r.post })) };
}
export async function finishSync(): Promise<Result> { await requireUser(); return refresh(); }

/** A new address makes the old one stop working. */
export async function newBoardLink(): Promise<Result> {
  const { supabase, user } = await requireUser();
  const token = Buffer.from(crypto.getRandomValues(new Uint8Array(24))).toString("base64url");
  const { error } = await supabase.from("board_links").upsert({ user_id: user.id, token, active: true, created_at: new Date().toISOString() });
  return error ? dbFail("newBoardLink", error) : refresh();
}
export async function setBoardLink(active: boolean): Promise<Result> {
  const { supabase, user } = await requireUser();
  const { error } = await supabase.from("board_links").update({ active: active === true }).eq("user_id", user.id);
  return error ? dbFail("setBoardLink", error) : refresh();
}
