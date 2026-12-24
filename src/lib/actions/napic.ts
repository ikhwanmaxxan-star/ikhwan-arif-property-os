"use server";

import { revalidatePath } from "next/cache";
import { NAPIC_PARTS } from "@/lib/market";
import { NAPIC_NAME, napicSales, napicVersion } from "@/lib/napic";
import { requireOwner } from "@/lib/supabase/server";
import type { Result } from "@/lib/types";
import { uuid } from "@/lib/validation";
import { dbFail, fail } from "./helpers";

const unreachable = (where: string, e: unknown) => { console.error(where, e instanceof Error ? e.message : "unknown"); return fail("NAPIC could not be reached. The sales you already have are kept. Try again later."); };

/** Asks NAPIC when it last published, and opens a new copy only when there is something newer. */
export async function startOfficial(): Promise<Result<{ job: string; version: number } | null>> {
  const { supabase } = await requireOwner();
  const { data: have, error } = await supabase.from("market_official").select("version").maybeSingle();
  if (error) return dbFail("startOfficial", error);
  let version: number;
  try { version = await napicVersion(); } catch (e) { return unreachable("napicVersion", e); }
  if (have?.version === version) {
    const { error } = await supabase.rpc("checked_official");
    return error ? dbFail("checkedOfficial", error) : { ok: true, data: null };
  }
  const job = await supabase.from("import_jobs").insert({ file_name: NAPIC_NAME, source_channel: NAPIC_NAME, kind: "Market Data" }).select("id").single();
  return job.error ? dbFail("startOfficial", job.error) : { ok: true, data: { job: job.data.id, version } };
}

export async function copyOfficial(job: string, part: number): Promise<Result<{ added: number }>> {
  const s = NAPIC_PARTS.at(Number.isInteger(part) && part >= 0 ? part : NAPIC_PARTS.length);
  if (!s || !uuid.safeParse(job).success) return fail("Import not found.");
  const { supabase } = await requireOwner();
  let rows;
  try { rows = await napicSales(s.state, s.district); } catch (e) { return unreachable("napicSales", e); }
  if (!rows.length) return fail(`NAPIC sent no sales for ${s.district ?? s.state}. The sales you already have are kept.`);
  for (let i = 0; i < rows.length; i += 1000) {
    const { error } = await supabase.rpc("import_official", { p_job: job, p_rows: rows.slice(i, i + 1000) });
    if (error) return dbFail("importOfficial", error);
  }
  return { ok: true, data: { added: rows.length } };
}

export async function finishOfficial(job: string, version: number): Promise<Result<{ records: number }>> {
  if (!uuid.safeParse(job).success || !Number.isSafeInteger(version)) return fail("Import not found.");
  const { supabase } = await requireOwner();
  const { data, error } = await supabase.rpc("finish_official", { p_job: job, p_version: version });
  if (error) return dbFail("finishOfficial", error);
  revalidatePath("/radar", "layout");
  return { ok: true, data: { records: data } };
}
