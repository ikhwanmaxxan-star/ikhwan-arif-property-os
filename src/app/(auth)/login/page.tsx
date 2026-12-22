import type { Metadata } from "next";
import { LoginForm } from "@/components/auth/login-form";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const [{ next, error }, supabase] = await Promise.all([searchParams, createClient()]);
  const { data: open, error: dbError } = await supabase.rpc("is_registration_open");
  if (dbError) console.error("[login]", dbError.message);
  // Only same-site paths, never //host or /\host
  const target = next && /^\/(?![/\\])/.test(next) ? next : "/dashboard";
  return (
    <LoginForm firstRun={open === true} next={target}
      notice={dbError ? "The database could not be reached. Check that the project is running and its migrations are applied." : error ? "That link has expired or was already used. Please try again." : undefined} />
  );
}
