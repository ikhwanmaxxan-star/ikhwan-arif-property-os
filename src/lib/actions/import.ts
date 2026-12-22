"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/supabase/server";
import type { Result } from "@/lib/types";
import { masterSchema, uuid } from "@/lib/validation";
import { dbFail, fail } from "./helpers";

const jobSchema = z.object({ file_name: z.string().trim().min(1).max(200), kind: z.enum(["CSV", "Excel", "JSON", "Text"]), source_channel: z.string().trim().max(160).nullable() });
export async function startImport(input: z.input<typeof jobSchema>): Promise<Result<{ id: string }>> {
  const p = jobSchema.safeParse(input);
  if (!p.success) return fail("The file name or source is too long.");
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("import_jobs").insert({ ...p.data, source_channel: p.data.source_channel || null }).select("id").single();
  return error ? dbFail("startImport", error) : { ok: true, data };
}

const batchSchema = z.array(z.object({ row: z.number().int().positive(), review: z.string().max(4000), fields: z.record(z.string(), z.string().max(8000)) })).min(1).max(200);
export type BatchResult = { added: number; updated: number; repeated: number; rejected: { row: number; reason: string }[] };

/** Checks every row again on the server, then saves the good ones together. Safe to repeat. */
export async function importBatch(job: string, rows: unknown, last: boolean): Promise<Result<BatchResult>> {
  const b = batchSchema.safeParse(rows);
  if (!uuid.safeParse(job).success || !b.success) return fail("This part of the file could not be read.");
  const good: Record<string, unknown>[] = [];
  const rejected: BatchResult["rejected"] = [];
  for (const { row, fields, review } of b.data) {
    const p = masterSchema.safeParse({ coa_status: "Unknown", ad_permission: "Unknown", availability: "Unverified", ...fields });
    const key = fields.source_key;
    if (p.success && key && key.length <= 600) good.push({ ...p.data, source_key: key, review_note: review.trim().slice(0, 2000) || null });
    else rejected.push({ row, reason: p.success ? "The row could not be identified" : `${p.error.issues[0].path.join(" ").replace(/_/g, " ")}: ${p.error.issues[0].message}` });
  }
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("import_master", { p_job: job, p_rows: good as never, p_failed: rejected.length });
  if (error) return dbFail("importBatch", error);
  if (last) revalidatePath("/", "layout");
  return { ok: true, data: { ...(data as Omit<BatchResult, "rejected">), rejected } };
}

export async function undoImport(job: string): Promise<Result> {
  if (!uuid.safeParse(job).success) return fail("Import not found.");
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc("undo_import", { p_job: job });
  if (error) return dbFail("undoImport", error);
  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}
