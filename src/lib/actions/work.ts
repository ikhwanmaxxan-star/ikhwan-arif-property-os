"use server";

import { revalidatePath } from "next/cache";
import { RELATIONSHIP_TYPES } from "@/lib/constants";
import { leadPattern, likePattern } from "@/lib/queries";
import { requireUser } from "@/lib/supabase/server";
import type { PickerOption, Result } from "@/lib/types";
import { eventSchema, linkSchema, profileSchema, taskSchema, uuid } from "@/lib/validation";
import { dbFail, fail, invalid } from "./helpers";

type Input = Record<string, unknown>;
const done = (): Result => {
  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
};
const badId = (id: string | null) => id !== null && !uuid.safeParse(id).success;

// ------------------------------------------------------------------ tasks
export async function saveTask(id: string | null, input: Input): Promise<Result> {
  if (badId(id)) return fail("Task not found.");
  const p = taskSchema.safeParse(input);
  if (!p.success) return invalid(p.error);
  const { supabase } = await requireUser();
  const q = id ? supabase.from("follow_up_tasks").update(p.data).eq("id", id) : supabase.from("follow_up_tasks").insert(p.data);
  const { error } = await q.select("id").single();
  return error ? dbFail("saveTask", error) : done();
}

export async function setTaskCompleted(id: string, completed: boolean): Promise<Result> {
  if (badId(id)) return fail("Task not found.");
  const { supabase } = await requireUser();
  const { error } = await supabase.from("follow_up_tasks")
    .update({ status: completed ? "Completed" : "Pending" }).eq("id", id).select("id").single();
  return error ? dbFail("setTaskCompleted", error) : done();
}

export async function deleteTask(id: string): Promise<Result> {
  if (badId(id)) return fail("Task not found.");
  const { supabase } = await requireUser();
  const { error } = await supabase.from("follow_up_tasks").delete().eq("id", id);
  return error ? dbFail("deleteTask", error) : done();
}

// ------------------------------------------------------------------ calendar
export async function saveEvent(id: string | null, input: Input): Promise<Result> {
  if (badId(id)) return fail("Event not found.");
  const p = eventSchema.safeParse(input);
  if (!p.success) return invalid(p.error);
  const { supabase } = await requireUser();
  const q = id ? supabase.from("calendar_events").update(p.data).eq("id", id) : supabase.from("calendar_events").insert(p.data);
  const { error } = await q.select("id").single();
  return error ? dbFail("saveEvent", error) : done();
}

export async function deleteEvent(id: string): Promise<Result> {
  if (badId(id)) return fail("Event not found.");
  const { supabase } = await requireUser();
  const { error } = await supabase.from("calendar_events").delete().eq("id", id);
  return error ? dbFail("deleteEvent", error) : done();
}

// ------------------------------------------------------------------ property ↔ lead links
export async function linkPropertyLead(input: Input): Promise<Result> {
  const p = linkSchema.safeParse(input);
  if (!p.success) return invalid(p.error);
  const { supabase } = await requireUser();
  const { error } = await supabase.from("property_lead_relationships").insert(p.data);
  if (error?.code === "23505") return fail("These two are already linked.");
  return error ? dbFail("linkPropertyLead", error) : done();
}

export async function updateLink(id: string, type: string): Promise<Result> {
  if (badId(id) || !(RELATIONSHIP_TYPES as readonly string[]).includes(type)) return fail("Invalid link.");
  const { supabase } = await requireUser();
  const { error } = await supabase.from("property_lead_relationships").update({ relationship_type: type }).eq("id", id).select("id").single();
  return error ? dbFail("updateLink", error) : done();
}

export async function unlink(id: string): Promise<Result> {
  if (badId(id)) return fail("Link not found.");
  const { supabase } = await requireUser();
  const { error } = await supabase.from("property_lead_relationships").delete().eq("id", id);
  return error ? dbFail("unlink", error) : done();
}

/** Powers the "find a lead / property" pickers. */
export async function searchRecords(kind: "lead" | "property", term: string): Promise<PickerOption[]> {
  const { supabase } = await requireUser();
  const q = String(term ?? "").slice(0, 100).trim();
  if (kind === "lead") {
    let query = supabase.from("leads").select("id, code, full_name, category, phone").order("updated_at", { ascending: false }).limit(8);
    if (q) query = query.ilike("search_text", leadPattern(q));
    const { data } = await query;
    return (data ?? []).map((l) => ({ id: l.id, label: l.full_name, hint: `${l.code} · ${l.category} · ${l.phone}` }));
  }
  let query = supabase.from("properties").select("id, code, title, area").order("updated_at", { ascending: false }).limit(8);
  if (q) query = query.ilike("search_text", likePattern(q));
  const { data } = await query;
  return (data ?? []).map((p) => ({ id: p.id, label: p.title, hint: `${p.code} · ${p.area}` }));
}

// ------------------------------------------------------------------ settings
export async function saveProfile(input: Input): Promise<Result> {
  const p = profileSchema.safeParse(input);
  if (!p.success) return invalid(p.error);
  const { supabase, user } = await requireUser();
  const { error } = await supabase.from("users").update(p.data).eq("id", user.id).select("id").single();
  return error ? dbFail("saveProfile", error) : done();
}
