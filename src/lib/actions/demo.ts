"use server";

import { revalidatePath } from "next/cache";
import { leadFields } from "@/lib/buyer";
import { CATEGORIES } from "@/lib/constants";
import { demoBuyers, demoListings, demoMarket, demoPosts } from "@/lib/demo";
import { requireUser } from "@/lib/supabase/server";
import type { Result } from "@/lib/types";
import { dbFail } from "./helpers";

/** Fictional and real records are kept apart by the database, not by this switch. */
export async function setDemoMode(on: boolean): Promise<Result> {
  const { supabase, user } = await requireUser();
  const flip = (demo_mode: boolean) => supabase.from("users").update({ demo_mode }).eq("id", user.id).select("id").single();
  const { error } = await flip(on === true);
  if (error) return dbFail("setDemoMode", error);
  if (on === true) {
    const problem = await fillDemo(supabase);
    if (problem) { await supabase.rpc("clear_demo"); await flip(false); return dbFail("fillDemo", problem); }
  }
  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}

async function fillDemo(supabase: Awaited<ReturnType<typeof requireUser>>["supabase"]) {
  const { count, error } = await supabase.from("master_listings").select("id", { count: "exact", head: true });
  if (error || count) return error;
  const rows = demoListings();
  const added = await supabase.from("master_listings").insert(rows.map((r) => r.row)).select("id");
  if (added.error) return added.error;
  const drops = await Promise.all(rows.flatMap((r, i) => (r.dropTo ? [supabase.from("master_listings").update({ asking_price: r.dropTo }).eq("id", added.data[i].id)] : [])));
  const failed = drops.find((d) => d.error)?.error;
  if (failed) return failed;
  const buyers = demoBuyers();
  const leads = await supabase.from("leads").insert(buyers.map((b) => ({ ...b.lead, ...leadFields(b.criteria, CATEGORIES), category: b.criteria.txn === "For Rent" ? "Tenant" : "Buyer", source: "WhatsApp" }))).select("id, full_name");
  if (leads.error) return leads.error;
  const idOf = (name: string) => leads.data.find((l) => l.full_name === name)!.id;
  const saved = await supabase.from("buyer_searches").insert(buyers.map((b) => ({ lead_id: idOf(b.lead.full_name), message: b.message, criteria: b.criteria, seen_at: new Date(Date.now() - 4 * 864e5).toISOString() })));
  if (saved.error) return saved.error;
  const posts = await supabase.from("wanted_posts").insert(demoPosts());
  if (posts.error) return posts.error;
  const market = await supabase.from("market_records").insert(demoMarket());
  if (market.error) return market.error;
  const task = await supabase.from("follow_up_tasks").insert({ lead_id: leads.data[0].id, title: "Hantar pilihan rumah kepada pembeli", due_at: new Date(Date.now() + 864e5).toISOString() });
  return task.error;
}

/** Removes the fictional records and returns to Live Mode. Real records are never touched. */
export async function clearDemo(): Promise<Result> {
  const { supabase, user } = await requireUser();
  const { error } = await supabase.rpc("clear_demo");
  if (error) return dbFail("clearDemo", error);
  const off = await supabase.from("users").update({ demo_mode: false }).eq("id", user.id);
  if (off.error) return dbFail("clearDemo", off.error);
  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}
