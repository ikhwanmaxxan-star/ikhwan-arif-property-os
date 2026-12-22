"use client";

import { useState } from "react";
import Link from "next/link";
import { FormErrors, readForm, SubmitButton, TextField, useFormAction } from "@/components/shared/form";
import { signIn, signUp } from "@/lib/actions/auth";

export function LoginForm({ firstRun, next, notice }: { firstRun: boolean; next: string; notice?: string }) {
  const { pending, errors, run } = useFormAction();
  const [sent, setSent] = useState(false);
  // Full navigation so every page is rendered with the new session.
  const go = () => window.location.assign(next);

  if (sent)
    return (
      <div role="status">
        <h1 className="text-xl font-semibold">Check your email</h1>
        <p className="mt-2 text-sm text-muted-foreground">Open the confirmation link in this browser to finish creating your account.</p>
      </div>
    );
  return (
    <form noValidate onSubmit={(e) => {
      e.preventDefault();
      const input = readForm(e.currentTarget);
      if (firstRun) run(() => signUp(input), (d) => (d.needsConfirmation ? setSent(true) : go()));
      else run(() => signIn(input), go);
    }}>
      <h1 className="text-xl font-semibold">{firstRun ? "Create your owner account" : "Sign in"}</h1>
      <p className="mt-1 mb-6 text-sm text-muted-foreground">
        {firstRun ? "This can only be done once. Registration closes as soon as your account exists." : "Welcome back."}
      </p>
      {notice && <p role="alert" className="mb-4 rounded-md border border-destructive/20 bg-[#fdecea] px-3 py-2 text-sm text-[#9f1f15]">{notice}</p>}
      <FormErrors errors={errors}>
        <div className="space-y-4">
          {firstRun && <TextField name="full_name" label="Full name" autoComplete="name" autoFocus />}
          <TextField name="email" label="Email" type="email" autoComplete="email" autoFocus={!firstRun} />
          <TextField name="password" label="Password" type="password" autoComplete={firstRun ? "new-password" : "current-password"} hint={firstRun ? "At least 10 characters" : undefined} />
          <SubmitButton pending={pending} className="w-full">{firstRun ? "Create account" : "Sign in"}</SubmitButton>
        </div>
      </FormErrors>
      {!firstRun && <Link href="/forgot-password" className="mt-4 inline-block text-sm text-brand hover:underline">Forgot your password?</Link>}
    </form>
  );
}
