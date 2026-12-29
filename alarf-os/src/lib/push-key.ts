"use server";

import * as webpush from "web-push";
import { requireUser } from "./supabase/server";

/** The key a phone needs before it accepts messages from this app. Made the first time it is asked for. */
export async function pushKey(): Promise<string> {
  const { supabase } = await requireUser(), old = await supabase.rpc("push_key");
  if (old.data) return old.data;
  const k = webpush.generateVAPIDKeys(), made = await supabase.rpc("push_key", { new_public: k.publicKey, new_private: k.privateKey });
  if (!made.data) throw new Error("No push key");
  return made.data;
}
