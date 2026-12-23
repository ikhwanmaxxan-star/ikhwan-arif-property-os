"use client";

import { FormErrors, readForm, SubmitButton, TextField, useFormAction } from "@/components/shared/form";
import { acceptInvite } from "@/lib/actions/auth";

export function JoinForm({ token, email, reset }: { token: string; email: string; reset: boolean }) {
  const { pending, errors, run } = useFormAction();
  return (
    <form noValidate onSubmit={(e) => {
      e.preventDefault();
      const input = readForm(e.currentTarget);
      run(() => acceptInvite(token, input), () => window.location.assign(reset ? "/dashboard" : "/telegram"));
    }}>
      <h1 className="text-xl font-semibold">{reset ? "Choose a new password" : "Create your account"}</h1>
      <p className="mt-1 mb-6 text-sm text-muted-foreground">{reset ? "You will be signed out everywhere else." : "Your listings, buyers and Telegram are yours alone. Other members cannot see them."}</p>
      <FormErrors errors={errors}>
        <div className="space-y-4">
          <TextField name="email" label="Email" type="email" value={email} readOnly autoComplete="username" />
          {!reset && <TextField name="full_name" label="Full name" autoComplete="name" autoFocus />}
          <TextField name="password" label="Password" type="password" autoComplete="new-password" autoFocus={reset} hint="At least 10 characters" />
          <SubmitButton pending={pending} className="w-full">{reset ? "Save and sign in" : "Create account"}</SubmitButton>
        </div>
      </FormErrors>
    </form>
  );
}
