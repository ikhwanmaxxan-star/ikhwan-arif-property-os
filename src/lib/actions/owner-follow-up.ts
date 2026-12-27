"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fromLocalInput, toLocalInput } from "@/lib/format";
import { getProfile, requireOwner } from "@/lib/supabase/server";
import type { Result } from "@/lib/types";

export async function ownerFollowUp(chatId: string, when: string | null): Promise<Result> {
  const { supabase, user } = await requireOwner();
  if (!z.uuid().safeParse(chatId).success) return { ok: false, error: "Invalid owner." };
  if ((await getProfile()).demo_mode) return { ok: false, error: "Leave Demo Mode to update live follow-ups." };
  if (when !== null && (!z.iso.datetime({ local: true, precision: -1 }).safeParse(when).success ||
      !/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(when) || toLocalInput(fromLocalInput(when)) !== when)) {
    return { ok: false, error: "Choose a valid date and time." };
  }
  const { data: c, error } = await supabase.from("assistant_chats").select("id,name,lead_id,handler")
    .eq("id", chatId).eq("user_id", user.id).maybeSingle();
  if (error || !c) return { ok: false, error: "Owner record unavailable. Refresh the page." };
  if (when && c.handler === "Opted Out") return { ok: false, error: "This owner opted out." };

  // One dedicated Tasks reminder per chat. Use its immutable UUID, so phone edits,
  // changing category and repeat submissions do not create more reminders.
  const task = await supabase.from("follow_up_tasks").select("id").eq("id", c.id).eq("user_id", user.id).eq("demo", false).maybeSingle();
  if (task.error || (!task.data && !when)) return { ok: false, error: "Refresh and try again." };
  const result = task.data
    ? await supabase.from("follow_up_tasks").update(when
      ? { due_at: fromLocalInput(when), status: "Pending" }
      : { status: "Completed" }).eq("id", c.id).eq("user_id", user.id).eq("demo", false).select("id").single()
    : await supabase.from("follow_up_tasks").insert({
      id: c.id, user_id: user.id, lead_id: c.lead_id, title: ("Follow up · " + (c.name || "Owner")).slice(0, 190),
      description: "Owner Assistant / Owner Leads", due_at: fromLocalInput(when!), demo: false,
    }).select("id").single();
  if (result.error) return { ok: false, error: "Could not save the reminder. Refresh and try again." };
  revalidatePath("/tasks");
  revalidatePath("/assistant/leads");
  revalidatePath("/dashboard");
  return { ok: true, data: undefined };
}
