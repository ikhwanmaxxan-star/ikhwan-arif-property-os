import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createServerClient } from "@supabase/ssr";
import { supabaseEnv } from "./env";

/** Acts as the signed-in user, so every query is subject to row level security. */
export async function createClient() {
  const { url, key } = supabaseEnv(), store = await cookies();
  return createServerClient(url, key, {
    cookies: {
      getAll: () => store.getAll(),
      setAll(list) {
        try { list.forEach(({ name, value, options }) => store.set(name, value, options)); }
        catch { /* Server Components cannot write cookies; proxy.ts refreshes the session instead. */ }
      },
    },
  });
}

export const requireUser = cache(async () => {
  const supabase = await createClient(), { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login");
  return { supabase, user: data.user };
});
