"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { normalizePhone } from "@/lib/format";
import { createClient, requireOwner } from "@/lib/supabase/server";
import type { Result } from "@/lib/types";
import { dbFail, fail } from "./helpers";
import { sellerNote, sellerSource, type Answers } from "@/lib/assistant/btp-seller";

const form = z.object({
  name: z.string().trim().min(2, "Sila isi nama anda").max(160, "Nama terlalu panjang"),
  phone: z.string().trim().max(30, "Sila semak nombor telefon").refine((v) => { const n = normalizePhone(v).length; return n >= 9 && n <= 15; }, "Sila semak nombor telefon"),
  about: z.string().trim().max(300, "Terlalu panjang"), website: z.string().max(500),
});

/** Public: filled in by someone who tapped the ad. The database checks the link and the daily limit. */
export async function sendAdLead(token: string, input: unknown, seller = false,
  campaign: (Answers & { code: string; adId: string }) | null = null): Promise<Result> {
  const p = form.safeParse(input);
  if (!p.success) return fail("Sila semak semula.", Object.fromEntries(p.error.issues.map((i) => [String(i.path[0]), i.message])));
  if (typeof token !== "string") return fail("Halaman ini sudah ditutup.");
  if (p.data.website) return { ok: true, data: undefined }; // people never see this field, only programs fill it in
  if (seller && p.data.about.length < 3) {
    return fail("Sila isi kawasan rumah.", { about: "Sila isi nama taman dan bandar" });
  }
  let about = p.data.about;
  if (campaign !== null) {
    const source = seller && sellerSource(campaign?.code, campaign?.adId);
    if (!source) return fail("Sumber iklan tidak sah.");
    const note = sellerNote(source, campaign, about);
    if (!note.about) return fail(note.error ?? "Sila semak semula.");
    about = note.about;
  }
  const { error } = await (await createClient()).rpc("ad_lead", { p_token: token, p_name: p.data.name, p_phone: p.data.phone, p_about: about });
  if (!error) return { ok: true, data: undefined };
  if (error.code === "P0002") return fail("Halaman ini sudah ditutup.");
  console.error("[sendAdLead]", error.code);
  return fail("Tak dapat dihantar. Sila cuba lagi, atau terus WhatsApp.");
}

const done = (): Result => { revalidatePath("/assistant", "layout"); return { ok: true, data: undefined }; };
export async function newAdPage(): Promise<Result> {
  const { supabase, user } = await requireOwner();
  const token = Buffer.from(crypto.getRandomValues(new Uint8Array(24))).toString("base64url");
  const { error } = await supabase.from("lead_links").insert({ user_id: user.id, token });
  return error && error.code !== "23505" ? dbFail("newAdPage", error) : done(); // the address stays the same, because a running ad points at it
}
export async function setAdPage(active: boolean): Promise<Result> {
  const { supabase, user } = await requireOwner();
  const { error } = await supabase.from("lead_links").update({ active: active === true }).eq("user_id", user.id);
  return error ? dbFail("setAdPage", error) : done();
}
