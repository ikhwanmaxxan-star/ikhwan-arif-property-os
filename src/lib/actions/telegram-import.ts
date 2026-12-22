"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { Json } from "@/lib/database.types";
import { checkRows } from "@/lib/import-check";
import { getProfile, requireUser } from "@/lib/supabase/server";
import type { Result } from "@/lib/types";
import { criteriaSchema, uuid } from "@/lib/validation";
import { cleaningPhotos, dbFail, fail } from "./helpers";

const channel = z.string().trim().min(1).max(160);

/** One import per channel, so each source can be removed by itself. */
export async function startTelegramImport(name: string): Promise<Result<{ id: string }>> {
  const p = channel.safeParse(name);
  if (!p.success) return fail("This channel has no usable name.");
  if ((await getProfile()).demo_mode) return fail("Switch to Live Mode before you import real messages.");
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("import_jobs").insert({ file_name: p.data, kind: "Telegram Export", source_channel: p.data, status: "Running" }).select("id").single();
  return error ? dbFail("startTelegramImport", error) : { ok: true, data };
}

const url = z.string().max(300).regex(/^https:\/\/t\.me\//).nullable();
const batch = z.object({
  rows: z.array(z.object({ row: z.number().int().positive(), review: z.string().max(4000), fields: z.record(z.string(), z.string().max(8000)) })).max(200),
  wanted: z.array(z.object({ source_key: z.string().min(1).max(600), message: z.string().min(1).max(4000), criteria: z.unknown(), agent_phone: z.string().max(30).nullable(), source_channel: channel, source_url: url, posted_on: z.string().regex(/^\d{4}-\d\d-\d\d$/).nullable() })).max(200),
});
export type TelegramBatch = z.input<typeof batch>;
export type TelegramSaved = { added: number; updated: number; repeated: number; wanted: number; rejected: { row: number; reason: string }[] };

/** Every row is checked again here. Safe to repeat: known messages are recognised. */
export async function importTelegramBatch(job: string, input: TelegramBatch): Promise<Result<TelegramSaved>> {
  const b = batch.safeParse(input);
  if (!uuid.safeParse(job).success || !b.success) return fail("This part of the file could not be read.");
  const { good, rejected } = checkRows(b.data.rows);
  const wanted = b.data.wanted.flatMap((w) => { const c = criteriaSchema.safeParse(w.criteria); if (!c.success) rejected.push({ row: 0, reason: "WTB requirement could not be read" }); return c.success ? [{ ...w, criteria: c.data }] : []; });
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("import_telegram", { p_job: job, p_rows: good, p_wanted: wanted as unknown as Json, p_failed: rejected.length });
  if (error) return dbFail("importTelegramBatch", error);
  return { ok: true, data: { ...(data as Omit<TelegramSaved, "rejected">), rejected } };
}

const count = z.number().int().min(0).max(1e8);
const finish = z.object({ status: z.enum(["Done", "Cancelled"]), messages: count, irrelevant: count, forwarded: count,
  report: z.array(z.object({ message: z.number().int(), date: z.string().max(10), url: z.string().max(300), reason: z.string().max(200) })).max(500) });
export async function finishTelegramImport(job: string, input: z.input<typeof finish>): Promise<Result> {
  const p = finish.safeParse(input);
  if (!uuid.safeParse(job).success || !p.success) return fail("The import summary could not be saved.");
  const { supabase } = await requireUser();
  const { error } = await supabase.from("import_jobs").update(p.data).eq("id", job).select("id").single();
  if (error) return dbFail("finishTelegramImport", error);
  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}

/** Deletes everything that came from one channel's export files, across all its imports. */
export async function removeTelegramSource(name: string): Promise<Result> {
  if (!channel.safeParse(name).success) return fail("Channel not found.");
  const { supabase } = await requireUser();
  const jobs = await supabase.from("import_jobs").select("id").eq("kind", "Telegram Export").eq("source_channel", name).order("created_at", { ascending: false });
  if (jobs.error) return dbFail("removeTelegramSource", jobs.error);
  for (const { id } of jobs.data) {
    const { error } = await cleaningPhotos(supabase, "import_id", id, () => supabase.rpc("undo_import", { p_job: id }));
    if (error) return dbFail("removeTelegramSource", error);
  }
  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}
