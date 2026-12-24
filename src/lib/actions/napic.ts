"use server";

import { revalidatePath } from "next/cache";
import { NAPIC_PARTS, RADAR_STATES } from "@/lib/market";
import { NAPIC_NAME, napicSales, napicVersion } from "@/lib/napic";
import { requireOwner } from "@/lib/supabase/server";
import type { Result } from "@/lib/types";
import { uuid } from "@/lib/validation";
import { dbFail, fail } from "./helpers";

const unreachable = (where: string, e: unknown) => { console.error(where, e instanceof Error ? e.message : "unknown"); return fail("NAPIC could not be reached. The sales you already have are kept. Try again later."); };

type Client = Awaited<ReturnType<typeof requireOwner>>["supabase"];
/** Two copies at once would take each other's records, so only the one started last goes on. */
async function replaced(supabase: Client, job: string) {
  const { data, error } = await supabase.from("import_jobs").select("id").eq("kind", "Market Data").eq("source_channel", NAPIC_NAME).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (error) return dbFail("replaced", error);
  return data?.id === job ? null : fail("NAPIC's sales are being copied in another window. This one has stopped.");
}
/** How many official sales there are, or 0 when one of the states has none. */
async function complete(supabase: Client, job?: string) {
  const counts = await Promise.all(RADAR_STATES.map((s) => {
    const q = supabase.from("market_records").select("id", { count: "exact", head: true }).eq("shared", true).eq("state", s);
    return job ? q.eq("import_id", job) : q;
  }));
  for (const c of counts) if (c.error) throw new Error(c.error.message);
  return counts.every((c) => c.count) ? counts.reduce((n, c) => n + c.count!, 0) : 0;
}

/** Asks NAPIC when it last published, and opens a new copy only when there is something newer. */
export async function startOfficial(): Promise<Result<{ job: string; version: number } | null>> {
  const { supabase } = await requireOwner();
  const { data: have, error } = await supabase.from("market_official").select("version, records").maybeSingle();
  if (error) return dbFail("startOfficial", error);
  let version: number;
  try { version = await napicVersion(); } catch (e) { return unreachable("napicVersion", e); }
  if (have?.version === version && (await complete(supabase)) >= Math.max(1, have.records)) {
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
  const stop = await replaced(supabase, job);
  if (stop) return stop;
  let rows;
  try { rows = await napicSales(s.state, s.district); } catch (e) { return unreachable("napicSales", e); }
  if (!rows.length) return fail(`NAPIC sent no sales for ${s.district ?? s.state}. The sales you already have are kept.`);
  for (let i = 0; i < rows.length; i += 1000) {
    const stop = await replaced(supabase, job);
    if (stop) return stop;
    const { error } = await supabase.rpc("import_official", { p_job: job, p_rows: rows.slice(i, i + 1000) });
    if (error) return dbFail("importOfficial", error);
  }
  return { ok: true, data: { added: rows.length } };
}

export async function finishOfficial(job: string, version: number): Promise<Result<{ records: number }>> {
  if (!uuid.safeParse(job).success || !Number.isSafeInteger(version)) return fail("Import not found.");
  const { supabase } = await requireOwner();
  const stop = await replaced(supabase, job);
  if (stop) return stop;
  if (!(await complete(supabase, job))) return fail("Some of NAPIC's sales did not arrive. The sales you already have are kept. Try again.");
  const { data, error } = await supabase.rpc("finish_official", { p_job: job, p_version: version });
  if (error) return dbFail("finishOfficial", error);
  revalidatePath("/radar", "layout");
  return { ok: true, data: { records: data } };
}
