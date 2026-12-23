"use server";

import { redirect } from "next/navigation";
import { createClient, requireUser } from "@/lib/supabase/server";
import type { Result } from "@/lib/types";
import { joinSchema, newPasswordSchema, signInSchema, signUpSchema } from "@/lib/validation";
import { fail, invalid } from "./helpers";

type Input = Record<string, unknown>;
// On Vercel the app's own address is provided automatically, so NEXT_PUBLIC_SITE_URL is only needed elsewhere.
const siteUrl = () => {
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return (process.env.NEXT_PUBLIC_SITE_URL || (vercel ? `https://${vercel}` : "http://localhost:3000")).replace(/\/$/, "");
};

export async function signIn(input: Input): Promise<Result> {
  const p = signInSchema.safeParse(input);
  if (!p.success) return invalid(p.error);
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(p.data);
  if (error) {
    if (error.code === "email_not_confirmed") return fail("Confirm your email first. Check your inbox for the link.");
    if (error.code === "invalid_credentials") return fail("Email or password is incorrect.");
    if (error.code === "user_banned") return fail("Your access is paused. Ask the owner of this system.");
    if (error.status === 429) return fail("Too many attempts. Wait a minute and try again.");
    console.error("[signIn]", error.code, error.message);
    return fail("Could not sign in. Please try again.");
  }
  return { ok: true, data: undefined };
}

export async function signUp(input: Input): Promise<Result<{ needsConfirmation: boolean }>> {
  const p = signUpSchema.safeParse(input);
  if (!p.success) return invalid(p.error);
  const supabase = await createClient();
  const { data: open } = await supabase.rpc("is_registration_open");
  if (!open) return fail("Registration is closed. This system already has an owner.");
  const { data, error } = await supabase.auth.signUp({
    email: p.data.email,
    password: p.data.password,
    options: { data: { full_name: p.data.full_name }, emailRedirectTo: `${siteUrl()}/auth/callback` },
  });
  if (error) {
    console.error("[signUp]", error.code, error.message);
    if (error.code === "weak_password") return fail("Choose a stronger password.", { password: "Choose a stronger password" });
    return fail("Could not create the account. Please try again.");
  }
  return { ok: true, data: { needsConfirmation: !data.session } };
}

/** Uses a link from the owner: creates the member's account, or sets a new password for it, then signs in. */
export async function acceptInvite(token: unknown, input: Input): Promise<Result> {
  const p = joinSchema.safeParse(input);
  if (!p.success) return invalid(p.error);
  if (typeof token !== "string" || !/^[0-9a-f]{64}$/.test(token)) return fail("This link is not complete. Ask for a new one.");
  const supabase = await createClient();
  const { data: email, error } = await supabase.rpc("accept_invite", { p_token: token, p_name: p.data.full_name ?? "", p_password: p.data.password });
  if (error) {
    if (error.code === "P0001") return fail(error.message);
    console.error("[acceptInvite]", error.code, error.message);
    return fail("Could not create the account. Please try again.");
  }
  await supabase.auth.signOut({ scope: "local" }).catch(() => {});
  return signIn({ email, password: p.data.password });
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function requestPasswordReset(input: Input): Promise<Result> {
  const p = signInSchema.pick({ email: true }).safeParse(input);
  if (!p.success) return invalid(p.error);
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(p.data.email, {
    redirectTo: `${siteUrl()}/auth/callback?next=/reset-password`,
  });
  if (error?.status === 429) return fail("Please wait a minute before requesting another email.");
  if (error) console.error("[requestPasswordReset]", error.code, error.message);
  // Same answer whether or not the address exists.
  return { ok: true, data: undefined };
}

export async function updatePassword(input: Input): Promise<Result> {
  const p = newPasswordSchema.safeParse(input);
  if (!p.success) return invalid(p.error);
  const { supabase } = await requireUser();
  const { error } = await supabase.auth.updateUser({ password: p.data.password });
  if (error) {
    if (error.code === "same_password") return fail("Choose a password you have not used here.", { password: "This is your current password" });
    if (error.code === "reauthentication_needed") return fail("Sign out, sign in again, then change your password.");
    console.error("[updatePassword]", error.code, error.message);
    return fail("Could not change the password. Please try again.");
  }
  return { ok: true, data: undefined };
}
