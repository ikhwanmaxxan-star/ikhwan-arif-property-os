"use server";

import { createHash, randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { requireOwner } from "@/lib/supabase/server";
import type { Result } from "@/lib/types";
import { uuid } from "@/lib/validation";
import { dbFail, fail, invalid } from "./helpers";

const why = (context: string, e: { code?: string; message: string }) => (e.code === "P0001" ? fail(e.message) : dbFail(context, e));

/** The link is shown once; only its hash is stored. */
async function makeLink(email: string, member: string | null): Promise<Result<string>> {
  const { supabase } = await requireOwner(), token = randomBytes(32).toString("hex"), host = (await headers()).get("host") ?? "";
  // The generated types do not know that the member may be left out
  const { error } = await supabase.rpc("team_invite", { p_email: email, p_member: member as string, p_hash: createHash("sha256").update(token).digest("hex") });
  if (error) return why("makeLink", error);
  revalidatePath("/team");
  return { ok: true, data: `${/^(localhost|127\.)/.test(host) ? "http" : "https"}://${host}/join/${token}` };
}

export async function inviteMember(input: unknown): Promise<Result<string>> {
  const p = z.object({ email: z.email("Enter a valid email address").max(254) }).safeParse(input);
  return p.success ? makeLink(p.data.email, null) : invalid(p.error);
}
export async function passwordLink(id: string): Promise<Result<string>> {
  return uuid.safeParse(id).success ? makeLink("", id) : fail("Member not found.");
}
export async function pauseMember(id: string, paused: boolean): Promise<Result> {
  if (!uuid.safeParse(id).success) return fail("Member not found.");
  const { supabase } = await requireOwner(), { error } = await supabase.rpc("team_pause", { p_member: id, p_paused: paused === true });
  if (error) return why("pauseMember", error);
  revalidatePath("/team");
  return { ok: true, data: undefined };
}
export async function cancelInvite(id: string): Promise<Result> {
  if (!uuid.safeParse(id).success) return fail("Invitation not found.");
  const { supabase } = await requireOwner(), { error } = await supabase.from("team_invites").delete().eq("id", id).is("used_at", null);
  if (error) return dbFail("cancelInvite", error);
  revalidatePath("/team");
  return { ok: true, data: undefined };
}
