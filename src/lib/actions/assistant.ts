"use server";

import { createHash, randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { aiReady, askClaude } from "@/lib/assistant/ai";
import { confirmText } from "@/lib/assistant/inbox";
import { DEFAULT_SERVICES, promptVersion, type Line } from "@/lib/assistant/prompt";
import { EMPTY_FACTS, isOptOut, scoreOf, type Facts } from "@/lib/assistant/rules";
import { play, SCENARIOS } from "@/lib/assistant/scenarios";
import { answer } from "@/lib/assistant/turn";
import { registerWebhook, sendText, whatsappReady } from "@/lib/assistant/whatsapp";
import { CATEGORIES, OWNER_STAGES, TIMELINES } from "@/lib/constants";
import { formatDateTime, fromLocalInput } from "@/lib/format";
import { requireOwner } from "@/lib/supabase/server";
import type { Result } from "@/lib/types";
import { requiredPhone, uuid } from "@/lib/validation";
import { dbFail, fail, invalid } from "./helpers";

type Fail = Extract<Result, { ok: false }>;
const bad = (id: unknown) => !uuid.safeParse(id).success;
function done(): Result { revalidatePath("/assistant", "layout"); return { ok: true, data: undefined }; }
/** Messages the database functions wrote for people are shown as they are. */
const why = (context: string, e: { code?: string; message: string }): Fail => (e.code === "P0001" ? fail(e.message) : dbFail(context, e));

// ------------------------------------------------------------------ settings
async function newAddress() {
  const secret = randomBytes(32).toString("hex"), host = process.env.VERCEL_PROJECT_PRODUCTION_URL ?? (await headers()).get("host") ?? "";
  return { secret, address: `${/^(localhost|127\.)/.test(host) ? "http" : "https"}://${host}/api/whatsapp/${secret}` };
}
/** Only the hash is kept. The address used until now stops working. */
async function keepSecret({ supabase, user }: Awaited<ReturnType<typeof requireOwner>>, secret: string): Promise<Fail | null> {
  const secret_hash = createHash("sha256").update(secret).digest("hex");
  const had = await supabase.from("assistant_settings").update({ secret_hash }).eq("user_id", user.id).select("user_id");
  if (had.error) return dbFail("keepSecret", had.error);
  if (had.data.length) return null;
  const { error } = await supabase.from("assistant_settings").insert({ secret_hash, services: DEFAULT_SERVICES, prompt_version: promptVersion(DEFAULT_SERVICES) });
  return error ? dbFail("keepSecret", error) : null;
}

export async function createAddress(): Promise<Result<string>> {
  const me = await requireOwner(), { secret, address } = await newAddress(), problem = await keepSecret(me, secret);
  if (problem) return problem;
  done();
  return { ok: true, data: address };
}

/** The partner gets the address first, so a refusal leaves the one in use working. */
export async function connectWhatsApp(): Promise<Result> {
  const me = await requireOwner(), { secret, address } = await newAddress(), refused = await registerWebhook(address);
  if (refused) return fail(refused);
  return (await keepSecret(me, secret)) ? fail("360dialog has the new address, but it could not be saved here. Press the button again.") : done();
}

export async function setMode(input: unknown): Promise<Result> {
  const p = z.enum(["Off", "Draft", "Live"]).safeParse(input);
  if (!p.success) return fail("Choose Off, Draft or Live.");
  const { supabase, user } = await requireOwner();
  const { data: s, error } = await supabase.from("assistant_settings").select("services, tested_version").maybeSingle();
  if (error) return dbFail("setMode", error);
  if (!s) return fail("Create the WhatsApp address under Settings first.");
  const prompt_version = promptVersion(s.services);
  if (p.data !== "Off" && !aiReady()) return fail("The AI is not connected yet. See Settings.");
  if (p.data === "Live") {
    if (!whatsappReady()) return fail("WhatsApp is not connected yet. See Settings.");
    const ads = await supabase.from("assistant_ads").select("id", { count: "exact", head: true }).eq("use", "Owner");
    if (ads.error) return dbFail("setMode", ads.error);
    if (!ads.count) return fail("Mark an owner ad first.");
    if (s.tested_version !== prompt_version) return fail("Run the test conversations first. They are under Practice.");
  }
  const saved = await supabase.from("assistant_settings").update({ mode: p.data, prompt_version }).eq("user_id", user.id);
  return saved.error ? dbFail("setMode", saved.error) : done();
}

export async function saveServices(input: unknown): Promise<Result> {
  const p = z.object({ services: z.string().trim().min(10, "Write at least a sentence").max(1500) }).safeParse(input);
  if (!p.success) return invalid(p.error);
  const { supabase, user } = await requireOwner();
  const { data, error } = await supabase.from("assistant_settings").update({ services: p.data.services, prompt_version: promptVersion(p.data.services) }).eq("user_id", user.id).select("user_id");
  if (error) return dbFail("saveServices", error);
  return data.length ? done() : fail("Create the WhatsApp address first.");
}

export async function setAdUse(id: string, use: unknown): Promise<Result> {
  const p = z.enum(["Owner", "Ignore"]).safeParse(use);
  if (bad(id) || !p.success) return fail("Ad not found.");
  const { supabase } = await requireOwner();
  const { error } = await supabase.from("assistant_ads").update({ use: p.data }).eq("id", id);
  return error ? dbFail("setAdUse", error) : done();
}

export async function unblock(id: string): Promise<Result> {
  if (bad(id)) return fail("Number not found.");
  const { supabase } = await requireOwner();
  const { error } = await supabase.from("assistant_blocked").delete().eq("id", id);
  return error ? dbFail("unblock", error) : done();
}

// ------------------------------------------------------------------ one chat
const bodySchema = z.object({ body: z.string().trim().min(1, "Write a message").max(4000) });
type Out = { number_id: string; contact: string; phone: string | null; message_id: string };

/** The message is already marked as being sent, so pressing twice cannot send it twice. */
async function deliver(out: Out, body: string): Promise<Result> {
  const { supabase } = await requireOwner();
  const r = await sendText(out.number_id, out.contact, out.phone, body);
  const { error } = await supabase.from("assistant_messages").update({ state: r.ok ? "Sent" : r.unknown ? "Unknown" : "Failed", ...(r.ok ? { wa_id: r.wa_id } : {}) }).eq("id", out.message_id).eq("state", "Sending");
  if (error) console.error("[deliver]", error.code);
  done();
  if (r.ok) return { ok: true, data: undefined };
  return fail(r.unknown ? "WhatsApp did not confirm this message. Check your phone before sending it again." : "WhatsApp did not accept this message. It was not sent.");
}

export async function approveDraft(id: string, input: unknown): Promise<Result> {
  const p = bodySchema.safeParse(input);
  if (bad(id)) return fail("Reply not found.");
  if (!p.success) return invalid(p.error);
  if (!whatsappReady()) return fail("WhatsApp is not connected yet. See Settings.");
  const { supabase } = await requireOwner();
  const { data, error } = await supabase.rpc("assistant_begin_send", { p_message: id, p_body: p.data.body });
  return error ? why("approveDraft", error) : deliver(data as Out, p.data.body);
}

export async function rejectDraft(id: string): Promise<Result> {
  if (bad(id)) return fail("Reply not found.");
  const { supabase } = await requireOwner();
  const { error } = await supabase.from("assistant_messages").update({ state: "Rejected" }).eq("id", id).eq("state", "Draft");
  return error ? dbFail("rejectDraft", error) : done();
}

export async function sendReply(chatId: string, input: unknown): Promise<Result> {
  const p = bodySchema.safeParse(input);
  if (bad(chatId)) return fail("Chat not found.");
  if (!p.success) return invalid(p.error);
  if (!whatsappReady()) return fail("WhatsApp is not connected yet. See Settings.");
  const { supabase } = await requireOwner();
  const { data, error } = await supabase.rpc("assistant_write", { p_chat: chatId, p_body: p.data.body });
  return error ? why("sendReply", error) : deliver(data as Out, p.data.body);
}

export async function takeOver(chatId: string): Promise<Result> {
  if (bad(chatId)) return fail("Chat not found.");
  const { supabase } = await requireOwner();
  // The chat first: from here on nothing the AI writes can be sent
  const { error } = await supabase.from("assistant_chats").update({ handler: "Human", handler_reason: "You took over" }).eq("id", chatId).eq("handler", "AI");
  if (error) return dbFail("takeOver", error);
  const drafts = await supabase.from("assistant_messages").update({ state: "Rejected" }).eq("chat_id", chatId).eq("state", "Draft");
  return drafts.error ? dbFail("takeOver", drafts.error) : done();
}

export async function handBack(chatId: string): Promise<Result> {
  if (bad(chatId)) return fail("Chat not found.");
  const { supabase } = await requireOwner();
  const { data, error } = await supabase.from("assistant_chats").update({ handler: "AI", handler_reason: null }).eq("id", chatId).eq("handler", "Human").select("id");
  if (error) return dbFail("handBack", error);
  return data.length ? done() : fail("This client asked not to be messaged.");
}

const noteSchema = z.string().trim().max(2000).transform((v) => v || null);

export async function addOwnerLead(input: unknown): Promise<Result> {
  const p = z.object({ name: z.string().trim().min(2, "Name is required").max(160), phone: requiredPhone, stage: z.enum(OWNER_STAGES), note: noteSchema }).safeParse(input);
  if (!p.success) return invalid(p.error);
  const { supabase } = await requireOwner();
  const { error } = await supabase.rpc("assistant_add", { p_name: p.data.name, p_phone: p.data.phone, p_stage: p.data.stage, p_note: p.data.note as string });
  return error ? why("addOwnerLead", error) : done();
}

export async function setStage(chatId: string, stage: unknown): Promise<Result> {
  const p = z.enum(OWNER_STAGES).safeParse(stage);
  if (bad(chatId) || !p.success) return fail("Choose a category.");
  const { supabase } = await requireOwner();
  const { data, error } = await supabase.from("assistant_chats").update({ stage: p.data }).eq("id", chatId).select("id");
  if (error) return dbFail("setStage", error);
  return data.length ? done() : fail("Lead not found.");
}

export async function saveNote(chatId: string, input: unknown): Promise<Result> {
  const p = z.object({ note: noteSchema }).safeParse(input);
  if (bad(chatId)) return fail("Lead not found.");
  if (!p.success) return invalid(p.error);
  const { supabase } = await requireOwner();
  const { data, error } = await supabase.from("assistant_chats").update({ note: p.data.note }).eq("id", chatId).select("id");
  if (error) return dbFail("saveNote", error);
  return data.length ? done() : fail("Lead not found.");
}

export async function markPersonal(chatId: string): Promise<Result> {
  if (bad(chatId)) return fail("Chat not found.");
  const { supabase } = await requireOwner();
  const { error } = await supabase.rpc("assistant_forget", { p_chat: chatId });
  return error ? why("markPersonal", error) : done();
}

export async function acceptAppointment(chatId: string, input: unknown): Promise<Result> {
  const p = z.object({ starts_at: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Choose a day and time") }).safeParse(input);
  if (bad(chatId)) return fail("Chat not found.");
  if (!p.success) return invalid(p.error);
  const at = fromLocalInput(p.data.starts_at);
  if (Date.parse(at) < Date.now()) return fail("Please check the highlighted fields.", { starts_at: "This time has passed" });
  const { supabase } = await requireOwner();
  const { data: c, error } = await supabase.from("assistant_chats").select("name, phone, facts, lead_id, handler, assistant_messages(body, author)").eq("id", chatId).maybeSingle();
  if (error) return dbFail("acceptAppointment", error);
  if (!c) return fail("Chat not found.");
  if (c.lead_id) {
    const r = await supabase.from("leads").update({ owner_appointment_at: at }).eq("id", c.lead_id).select("id");
    if (r.error) return dbFail("acceptAppointment", r.error);
    if (!r.data.length) return fail("Switch to Live Mode first, then accept the meeting."); // the lead is real, and Demo Mode hides it
  } else {
    const r = await supabase.from("calendar_events").insert({ title: `Appointment: ${(c.facts as Partial<Facts>).name ?? c.name ?? "WhatsApp owner"}`.slice(0, 200), event_type: "Owner Appointment", starts_at: at, ends_at: new Date(Date.parse(at) + 3_600_000).toISOString(), demo: false });
    if (r.error) return r.error.code === "42501" ? fail("Switch to Live Mode first, then accept the meeting.") : dbFail("acceptAppointment", r.error);
  }
  const saved = await supabase.from("assistant_chats").update({ appointment: "Accepted" }).eq("id", chatId);
  if (saved.error) return dbFail("acceptAppointment", saved.error);
  if (c.handler !== "Opted Out") {
    await supabase.from("assistant_messages").update({ state: "Rejected" }).eq("chat_id", chatId).eq("state", "Draft");
    const said = c.assistant_messages.filter((m) => m.author === "Client").map((m) => m.body ?? "");
    const draft = await supabase.from("assistant_messages").insert({ chat_id: chatId, author: "Ikhwan", body: confirmText(formatDateTime(at), said), state: "Draft" });
    if (draft.error) return dbFail("acceptAppointment", draft.error);
  }
  revalidatePath("/calendar");
  return done();
}

// ------------------------------------------------------------------ practice: never touches WhatsApp or the leads
const linesSchema = z.array(z.object({ author: z.enum(["Client", "AI"]), body: z.string().min(1).max(2000) })).min(1).max(60);
const short = z.string().max(500).nullable();
const factsSchema = z.object({
  ownership: z.enum(["owner", "family", "agent", "buyer", "tenant", "unknown"]), name: short, phone: short, location: short, property_type: z.enum(CATEGORIES).nullable(), expected_price: z.number().nullable(),
  timeline: z.enum(TIMELINES).nullable(), motivation: short, wants_consultation: z.boolean().nullable(), preferred_time: short,
});
export type Practised = { reply: string | null; facts: Facts; score: string | null; alerts: string[]; stopped: boolean; optOut: boolean; cost: number };
const services = async () => {
  const { supabase } = await requireOwner();
  return (await supabase.from("assistant_settings").select("services").maybeSingle()).data?.services ?? DEFAULT_SERVICES;
};

export async function practiseReply(lines: unknown, facts: unknown): Promise<Result<Practised>> {
  const text = await services(), l = linesSchema.safeParse(lines), f = factsSchema.safeParse(facts ?? EMPTY_FACTS);
  if (!l.success || !f.success || l.data.at(-1)!.author !== "Client") return fail("Start the practice chat again.");
  if (!aiReady()) return fail("The AI is not connected yet. See Settings.");
  if (isOptOut(l.data.at(-1)!.body)) return { ok: true, data: { reply: null, facts: f.data, score: scoreOf(f.data), alerts: [], stopped: true, optOut: true, cost: 0 } };
  const a = await answer(askClaude, l.data as Line[], f.data, text);
  return { ok: true, data: { reply: a.reply, facts: a.facts, score: a.score, alerts: a.step.alerts, stopped: a.step.stop, optOut: a.step.optOut, cost: a.cost } };
}

export type Tested = { passed: boolean; problems: string[]; lines: Line[]; cost: number };
/** Runs one test conversation and records the result here, so Live rests on what the server saw. */
export async function runScenario(index: unknown): Promise<Result<Tested>> {
  const p = z.number().int().min(0).max(SCENARIOS.length - 1).safeParse(index);
  if (!p.success) return fail("Test not found.");
  if (!aiReady()) return fail("The AI is not connected yet. See Settings.");
  const text = await services(), version = promptVersion(text), r = await play(askClaude, SCENARIOS[p.data], text), passed = r.problems.length === 0;
  const { supabase, user } = await requireOwner();
  const { data: s, error } = await supabase.from("assistant_settings").select("services, suite_version, suite_passed, tested_version").maybeSingle();
  if (error) return dbFail("runScenario", error);
  if (s && s.services === text) {
    const before = s.suite_version === version ? s.suite_passed.filter((i) => i !== p.data) : [], all = passed ? [...before, p.data] : before;
    const complete = all.length === SCENARIOS.length;
    const saved = await supabase.from("assistant_settings").update({
      suite_version: version, suite_passed: all, prompt_version: version,
      ...(complete ? { tested_version: version, tested_at: new Date().toISOString() } : !passed && s.tested_version === version ? { tested_version: null, tested_at: null } : {}),
    }).eq("user_id", user.id);
    if (saved.error) return dbFail("runScenario", saved.error);
  }
  return { ok: true, data: { passed, problems: r.problems, lines: r.lines, cost: r.cost } };
}
