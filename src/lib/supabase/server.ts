import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createServerClient } from "@supabase/ssr";
import type { Database } from "@/lib/database.types";
import type { Profile } from "@/lib/types";
import { supabaseEnv } from "./env";

/** Acts as the signed-in user, so every query is subject to row level security. */
export async function createClient() {
  const { url, key } = supabaseEnv();
  const store = await cookies();
  return createServerClient<Database>(url, key, {
    cookies: {
      getAll: () => store.getAll(),
      setAll(list) {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // Server Components cannot write cookies; proxy.ts refreshes the session instead.
        }
      },
    },
  });
}

/** Verified user + client, or a redirect to the login page. One check per request. */
export const requireUser = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login?ended=1"); // also when the owner paused this account a moment ago
  return { supabase, user: data.user };
});

/** For what belongs to the owner alone: the team, and the assistant that answers from the owner's WhatsApp. */
export const requireOwner = cache(async () => {
  const me = await requireUser();
  if (!(await getProfile()).is_owner) redirect("/dashboard");
  return me;
});

export const getProfile = cache(async (): Promise<Profile> => {
  const { supabase, user } = await requireUser();
  const { data, error } = await supabase.from("users").select("*").eq("id", user.id).single();
  if (error) throw new Error(`Could not load your profile: ${error.message}`);
  return data;
});
