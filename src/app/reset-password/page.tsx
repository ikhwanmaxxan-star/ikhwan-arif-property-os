import type { Metadata } from "next";
import { NewPasswordForm } from "@/components/auth/password-forms";
import { requireUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Choose a new password" };

export default async function Page() {
  await requireUser();
  return (
    <main className="os-reset os-signin mx-auto w-full max-w-md px-6 py-16">
      <h1 className="text-xl font-semibold">Choose a new password</h1>
      <p className="mt-1 mb-6 text-sm text-muted-foreground">Use at least 10 characters.</p>
      <NewPasswordForm redirectTo="/dashboard" />
    </main>
  );
}
