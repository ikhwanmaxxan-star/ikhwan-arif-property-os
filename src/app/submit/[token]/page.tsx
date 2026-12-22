import type { Metadata } from "next";
import { Logo } from "@/components/layout/nav";
import { SubmissionForm } from "@/components/submissions/form";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Send a listing", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function SubmitPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { data: owner, error } = await (await createClient()).rpc("submission_open", { p_token: token });
  if (error) throw new Error(error.message);
  return (
    <div className="min-h-dvh bg-background">
      <header className="bg-sidebar px-5 py-4 text-white"><Logo /></header>
      <main className="mx-auto max-w-2xl px-5 py-8">
        {owner ? <><h1 className="text-xl font-semibold">Send a listing to {owner}</h1><p className="mt-1 mb-6 text-sm text-muted-foreground">Hantar listing untuk co-agency. Paste the advertisement, add photos if you like, and choose what {owner} may do with it.</p><SubmissionForm token={token} owner={owner} /></>
          : <><h1 className="text-xl font-semibold">This link is no longer open</h1><p className="mt-1 text-sm text-muted-foreground">Ask the agent who gave it to you for a new one.</p></>}
      </main>
    </div>
  );
}
