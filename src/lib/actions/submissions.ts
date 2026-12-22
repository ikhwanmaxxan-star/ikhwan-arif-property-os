"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { checkRows } from "@/lib/import-check";
import { draftsFromMessage } from "@/lib/import";
import { IMAGE_BUCKET, MAX_IMAGES } from "@/lib/constants";
import { normalizePhone } from "@/lib/format";
import { createClient, getProfile, requireUser } from "@/lib/supabase/server";
import type { Result } from "@/lib/types";
import { uuid } from "@/lib/validation";
import { dbFail, fail, invalid } from "./helpers";

const TOKEN = /^[A-Za-z0-9_-]{24,64}$/;
const form = z.object({
  agent_name: z.string().trim().min(2, "Enter your name").max(160), agent_phone: z.string().trim().max(30).refine((v) => { const n = v.replace(/\D/g, "").length; return n >= 8 && n <= 15; }, "Enter your phone number"),
  agency_name: z.string().trim().max(160), agent_ren: z.string().trim().max(40), message: z.string().trim().min(10, "Paste the listing details").max(8000, "Use at most 8,000 characters"),
  source_url: z.string().trim().max(600).refine((v) => !v || /^https?:\/\/\S+$/i.test(v), "Paste the whole link, starting with https://"),
  agree: z.literal(true, "Tick this to send the listing"), coa_ok: z.boolean(), ads_ok: z.boolean(), photos_ok: z.boolean(),
});

/** Public: called by an agent who has the owner's link. The database checks the link and the daily limit. */
export async function submitListing(token: string, input: unknown): Promise<Result<{ folder: string }>> {
  if (typeof token !== "string" || !TOKEN.test(token)) return fail("This link is no longer open.");
  const p = form.safeParse(input);
  if (!p.success) return invalid(p.error);
  const { agree: _agree, ...data } = p.data;
  void _agree;
  const supabase = await createClient();
  const { data: folder, error } = await supabase.rpc("submit_listing", { p_token: token, p: data });
  if (error?.code === "P0002") return fail("This link is no longer open.");
  if (error?.code === "54000") return fail("Too many listings were sent today. Try again tomorrow.");
  if (error?.code === "23505") return fail("You have already sent this listing.");
  return error ? dbFail("submitListing", error) : { ok: true, data: { folder } };
}

const refresh = (): Result => { revalidatePath("/", "layout"); return { ok: true, data: undefined }; };

/** A new address makes the old one stop working. */
export async function newSubmissionLink(): Promise<Result> {
  const { supabase, user } = await requireUser();
  const token = Buffer.from(crypto.getRandomValues(new Uint8Array(24))).toString("base64url");
  const { error } = await supabase.from("submission_links").upsert({ user_id: user.id, token, active: true, created_at: new Date().toISOString() });
  return error ? dbFail("newSubmissionLink", error) : refresh();
}
export async function setSubmissionLink(active: boolean): Promise<Result> {
  const { supabase, user } = await requireUser();
  const { error } = await supabase.from("submission_links").update({ active: active === true }).eq("user_id", user.id);
  return error ? dbFail("setSubmissionLink", error) : refresh();
}

/** Moves a submission into the Master List, with the permissions the agent ticked. */
export async function acceptSubmission(id: string): Promise<Result<{ listings: number }>> {
  if (!uuid.safeParse(id).success) return fail("Submission not found.");
  const { supabase, user } = await requireUser();
  if ((await getProfile()).demo_mode) return fail("Return to Live Mode first.");
  const { data: s, error } = await supabase.from("submissions").select("*").eq("id", id).eq("status", "New").maybeSingle();
  if (error) return dbFail("acceptSubmission", error);
  if (!s) return fail("This listing was already dealt with.");
  const drafts = draftsFromMessage(s.message, { source_channel: `Sent by ${s.agent_name}`.slice(0, 160), posted_on: s.created_at.slice(0, 10) });
  for (const d of drafts) {
    Object.assign(d.fields, { agent_name: s.agent_name, agent_phone: s.agent_phone, ...(s.agency_name ? { agency_name: s.agency_name } : {}), ...(s.agent_ren ? { agent_ren: s.agent_ren } : {}), coa_status: s.coa_ok ? "COA Allowed" : "Unknown", ad_permission: s.ads_ok ? "Allowed" : "Unknown" });
    if (s.source_url) d.fields.source_url ??= s.source_url;
    // One agent's permission never carries over to a listing that came from somebody else
    d.fields.source_key = `s:${normalizePhone(s.agent_phone)}:${d.fields.source_key}`.slice(0, 600);
  }
  const { good, rejected } = checkRows(drafts.filter((d) => !d.error).map((d) => ({ row: d.row, review: d.review.join("\n").slice(0, 2000), fields: d.fields })));
  if (!good.length) return fail(`This listing could not be read: ${drafts.find((d) => d.error)?.error ?? rejected[0]?.reason ?? "no details"}. Ask the agent to send it again with the missing detail.`);
  // Claimed first, so pressing twice cannot add it twice
  const claim = await supabase.from("submissions").update({ status: "Accepted" }).eq("id", id).eq("status", "New").select("id");
  if (claim.error) return dbFail("acceptSubmission", claim.error);
  if (!claim.data.length) return fail("This listing was already dealt with.");
  const undo = () => supabase.from("submissions").update({ status: "New" }).eq("id", id);
  const job = await supabase.from("import_jobs").insert({ file_name: `Sent by ${s.agent_name}`.slice(0, 200), kind: "Submission", source_channel: s.agent_name }).select("id").single();
  if (job.error) { await undo(); return dbFail("acceptSubmission", job.error); }
  const saved = await supabase.rpc("import_master", { p_job: job.data.id, p_rows: good, p_failed: drafts.length - good.length });
  if (saved.error) { await supabase.from("import_jobs").delete().eq("id", job.data.id); await undo(); return dbFail("acceptSubmission", saved.error); }
  const { data: listings, error: e } = await supabase.from("master_listings").select("id").in("source_key", good.map((g) => String(g.source_key)));
  if (e) return dbFail("acceptSubmission", e);
  await supabase.from("submissions").update({ import_id: job.data.id }).eq("id", id);
  // Photos only have a clear owner when the message is about one property
  if (listings.length === 1) await takePhotos(supabase, user.id, id, listings[0].id, s.photos_ok);
  refresh();
  return { ok: true, data: { listings: listings.length } };
}

type Client = Awaited<ReturnType<typeof requireUser>>["supabase"];
async function takePhotos(supabase: Client, user: string, submission: string, listing: string, allowed: boolean) {
  const bucket = supabase.storage.from(IMAGE_BUCKET), folder = `${user}/submissions/${submission}`;
  const [{ data: files }, { count }] = await Promise.all([bucket.list(folder), supabase.from("master_photos").select("id", { count: "exact", head: true }).eq("listing_id", listing)]);
  const names = new Set((files ?? []).map((f) => f.name)), full = [...names].filter((n) => /^\d\.jpg$/.test(n) && names.has(n.replace(".jpg", ".thumb.jpg"))).sort().slice(0, MAX_IMAGES - (count ?? 0));
  let moved = 0;
  for (const n of full) {
    const to = `${user}/${listing}/${crypto.randomUUID()}.jpg`, thumb = to.replace(/\.jpg$/, ".thumb.jpg");
    const r = await Promise.all([bucket.copy(`${folder}/${n}`, to), bucket.copy(`${folder}/${n.replace(".jpg", ".thumb.jpg")}`, thumb)]);
    const bad = r.find((x) => x.error)?.error ?? (await supabase.from("master_photos").insert({ listing_id: listing, storage_path: to })).error;
    if (bad) { console.error("[takePhotos]", bad.message); await bucket.remove([to, thumb]); } else moved++;
  }
  if (moved && allowed) await supabase.from("master_listings").update({ photo_permission: "Allowed" }).eq("id", listing);
  if (moved === full.length) await dropFiles(supabase, folder, [...names]);
}
async function dropFiles(supabase: Client, folder: string, names: string[]) {
  if (!names.length) return;
  const { error } = await supabase.storage.from(IMAGE_BUCKET).remove(names.map((n) => `${folder}/${n}`));
  if (error) console.error("[dropFiles]", error.message);
}

/** Deletes the submission and its photos. */
export async function deleteSubmission(id: string): Promise<Result> {
  if (!uuid.safeParse(id).success) return fail("Submission not found.");
  const { supabase, user } = await requireUser();
  const { error } = await supabase.from("submissions").delete().eq("id", id);
  if (error) return dbFail("deleteSubmission", error);
  const folder = `${user.id}/submissions/${id}`, { data } = await supabase.storage.from(IMAGE_BUCKET).list(folder);
  await dropFiles(supabase, folder, (data ?? []).map((f) => f.name));
  return refresh();
}
