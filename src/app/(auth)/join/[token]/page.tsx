import type { Metadata } from "next";
import Link from "next/link";
import { JoinForm } from "@/components/auth/join-form";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Join", robots: { index: false }, referrer: "no-referrer" };

export default async function JoinPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params, supabase = await createClient();
  const { data } = /^[0-9a-f]{64}$/.test(token) ? await supabase.rpc("invite_info", { p_token: token }) : { data: null };
  const invite = data as { email: string; reset: boolean } | null;
  if (!invite) return (
    <div>
      <h1 className="text-xl font-semibold">This link no longer works</h1>
      <p className="mt-2 text-sm text-muted-foreground">It has expired or was already used. Ask the person who sent it for a new one.</p>
      <Link href="/login" className="mt-4 inline-block text-sm text-brand hover:underline">Go to sign in</Link>
    </div>
  );
  return <JoinForm token={token} email={invite.email} reset={invite.reset} />;
}
