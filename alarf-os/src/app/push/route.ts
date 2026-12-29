import { createClient } from "@supabase/supabase-js";
import * as webpush from "web-push";
import { today } from "@/lib/calc";
import { message, type ReminderData } from "@/lib/reminders";
import { supabaseEnv } from "@/lib/supabase/env";

type Jobs = { public: string; private: string; people: { devices: webpush.PushSubscription[]; data: ReminderData }[] };

/** Sends the nightly message. Only the database calls this, with a secret that never leaves it otherwise. */
export async function POST(request: Request) {
  const secret = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "", { url, key } = supabaseEnv();
  if (!/^[0-9a-f]{64}$/.test(secret)) return new Response(null, { status: 401 });
  const db = createClient(url, key, { auth: { persistSession: false } }), { data, error } = await db.rpc("push_jobs", { given: secret });
  if (error) { console.error(error); return new Response(null, { status: 500 }); }
  if (!data) return new Response(null, { status: 401 });
  const jobs = data as Jobs, test = Boolean((await request.json().catch(() => null))?.test), gone: string[] = [];
  let sent = 0, failed = 0;
  await Promise.all(jobs.people.flatMap(({ devices, data }) => {
    const m = message(data, today()) ?? (test ? { title: "Reminders are on", body: "Nothing is waiting to be keyed in.", count: 0 } : null);
    if (!m) return [];
    return devices.map(async (d) => {
      try { await webpush.sendNotification(d, JSON.stringify({ ...m, url: "/peringatan" }), { vapidDetails: { subject: "https://alarf-os.vercel.app", publicKey: jobs.public, privateKey: jobs.private }, TTL: 6 * 3600, urgency: "high", timeout: 10_000 }); sent++; }
      catch (e) { const status = (e as { statusCode?: number }).statusCode; if (status === 404 || status === 410) gone.push(d.endpoint); else { failed++; console.error("push failed", status ?? (e as Error).message); } }
    });
  }));
  if (gone.length) await db.rpc("push_forget", { given: secret, gone });
  return Response.json({ sent, failed, gone: gone.length });
}
