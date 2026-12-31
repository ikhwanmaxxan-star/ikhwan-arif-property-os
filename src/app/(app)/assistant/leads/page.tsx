import { OwnerDatabase } from "@/components/assistant/owner-database";
import { ownerLead, type OwnerLead } from "@/lib/assistant/owner-leads";
import { isoDay } from "@/lib/format";
import { requireOwner } from "@/lib/supabase/server";

export const metadata = { title: "Owner Leads" };

export default async function OwnerLeadsPage() {
  const { supabase, user } = await requireOwner();
  const rows: OwnerLead[] = [];
  // Keyset pagination avoids the inbox's 200-row cap and the PostgREST row cap.
  // Only send the fields shown to the account owner, never chat transcripts.
  let cursor = "";
  for (;;) {
    let query = supabase.from("assistant_chats")
      .select("id,name,phone,note,ad_id,created_at,stage,handler,facts")
      .eq("user_id", user.id).order("id").limit(100);
    if (cursor) query = query.gt("id", cursor);
    const { data, error } = await query;
    if (error) throw new Error("Could not load owner leads. Please retry.");
    if (!data.length) break;
    const tasks = await supabase.from("follow_up_tasks").select("id,due_at")
      .eq("user_id", user.id).eq("status", "Pending").eq("demo", false).in("id", data.map(c => c.id));
    if (tasks.error) throw new Error("Could not load follow-ups. Please retry.");
    const due = new Map(tasks.data.map(task => [task.id, task.due_at]));
    for (const c of data) rows.push(ownerLead(c, due.get(c.id) ?? null));
    if (data.length < 100) break;
    cursor = data[data.length - 1].id;
  }
  rows.sort((a, b) => Date.parse(b.created) - Date.parse(a.created));
  return <OwnerDatabase rows={rows} today={isoDay()} />;
}
