"use server";

import { revalidatePath } from "next/cache";
import { CLASSIFICATIONS, LEAD_STATUSES } from "@/lib/constants";
import type { Database } from "@/lib/database.types";
import { normalizePhone } from "@/lib/format";
import { requireUser } from "@/lib/supabase/server";
import type { Result } from "@/lib/types";
import { activitySchema, leadSchema, noteSchema, uuid } from "@/lib/validation";
import { dbFail, fail, invalid } from "./helpers";

type Input = Record<string, unknown>;

export async function saveLead(id: string | null, input: Input): Promise<Result<{ id: string; code: string }>> {
  if (id !== null && !uuid.safeParse(id).success) return fail("Lead not found.");
  const p = leadSchema.safeParse(input);
  if (!p.success) return invalid(p.error);
  const { supabase } = await requireUser();
  const row: Database["public"]["Tables"]["leads"]["Insert"] = p.data;
  const q = id ? supabase.from("leads").update(row).eq("id", id) : supabase.from("leads").insert(row);
  const { data, error } = await q.select("id, code").single();
  if (error?.code === "23505") {
    const { data: twin } = await supabase.from("leads").select("code, full_name")
      .eq("phone_normalized", normalizePhone(p.data.phone)).eq("category", p.data.category).maybeSingle();
    const who = twin ? `${twin.full_name} (${twin.code})` : "another lead";
    return fail(`This phone number is already saved for ${who} as ${p.data.category}.`, { phone: `Already used by ${who}` });
  }
  if (error) return dbFail("saveLead", error);
  revalidatePath("/", "layout");
  return { ok: true, data };
}

export async function deleteLead(id: string): Promise<Result> {
  if (!uuid.safeParse(id).success) return fail("Lead not found.");
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("leads").delete().eq("id", id).select("id");
  if (error) return dbFail("deleteLead", error);
  if (!data.length) return fail("This lead no longer exists.");
  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}

export async function updateLeadField(id: string, field: "status" | "classification", value: string): Promise<Result> {
  const allowed: readonly string[] = field === "status" ? LEAD_STATUSES : field === "classification" ? CLASSIFICATIONS : [];
  if (!uuid.safeParse(id).success || !allowed.includes(value)) return fail("Invalid value.");
  const { supabase } = await requireUser();
  const patch = field === "status" ? { status: value } : { classification: value };
  const { error } = await supabase.from("leads").update(patch).eq("id", id).select("id").single();
  if (error) return dbFail("updateLeadField", error);
  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}

export async function addNote(input: Input): Promise<Result> {
  const p = noteSchema.safeParse(input);
  if (!p.success) return invalid(p.error);
  const { supabase } = await requireUser();
  const { error } = await supabase.from("lead_notes").insert(p.data);
  if (error) return dbFail("addNote", error);
  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}

export async function deleteNote(id: string): Promise<Result> {
  if (!uuid.safeParse(id).success) return fail("Note not found.");
  const { supabase } = await requireUser();
  const { error } = await supabase.from("lead_notes").delete().eq("id", id);
  if (error) return dbFail("deleteNote", error);
  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}

/** Records a call, WhatsApp, meeting etc., with optional status change and next follow-up. */
export async function logActivity(input: Input): Promise<Result> {
  const p = activitySchema.safeParse(input);
  if (!p.success) return invalid(p.error);
  const { new_status, next_follow_up, ...activity } = p.data;
  const { supabase } = await requireUser();
  const { data: lead, error: e } = await supabase.from("leads").select("full_name, status").eq("id", activity.lead_id).single();
  if (e) return dbFail("logActivity", e);
  const { error } = await supabase.from("lead_activities").insert(activity);
  if (error) return dbFail("logActivity", error);

  const problems: string[] = [];
  if (new_status && new_status !== lead.status) {
    const { error: s } = await supabase.from("leads").update({ status: new_status }).eq("id", activity.lead_id);
    if (s) problems.push("the status was not updated");
  }
  if (next_follow_up) {
    const { error: t } = await supabase.from("follow_up_tasks").insert({
      lead_id: activity.lead_id, property_id: activity.property_id, due_at: next_follow_up,
      title: `Follow up with ${lead.full_name}`.slice(0, 200), priority: "Medium",
    });
    if (t) problems.push("the next follow-up was not created");
  }
  revalidatePath("/", "layout");
  if (problems.length) return fail(`Activity saved, but ${problems.join(" and ")}.`);
  return { ok: true, data: undefined };
}

export async function deleteActivity(id: string): Promise<Result> {
  if (!uuid.safeParse(id).success) return fail("Activity not found.");
  const { supabase } = await requireUser();
  const { error } = await supabase.from("lead_activities").delete().eq("id", id).eq("is_system", false);
  if (error) return dbFail("deleteActivity", error);
  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}
