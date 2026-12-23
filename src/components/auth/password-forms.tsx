"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { FormErrors, readForm, SubmitButton, TextField, useFormAction } from "@/components/shared/form";
import { requestPasswordReset, updatePassword } from "@/lib/actions/auth";

export function ForgotForm() {
  const { pending, errors, run } = useFormAction();
  const [sent, setSent] = useState(false);
  return (
    <div>
      <h1 className="text-xl font-semibold">Reset your password</h1>
      {sent ? (
        <p role="status" className="mt-2 text-sm text-muted-foreground">If that address has an account, a reset link is on its way. Open it in this browser.</p>
      ) : (
        <form noValidate className="mt-6 space-y-4" onSubmit={(e) => {
          e.preventDefault();
          const input = readForm(e.currentTarget);
          run(() => requestPasswordReset(input), () => setSent(true));
        }}>
          <FormErrors errors={errors}>
            <TextField name="email" label="Email" type="email" autoComplete="email" autoFocus />
            <SubmitButton pending={pending} className="w-full">Send reset link</SubmitButton>
          </FormErrors>
        </form>
      )}
      <p className="mt-4 text-sm text-muted-foreground">No email? Ask the owner of this system for a new password link.</p>
      <Link href="/login" className="mt-4 inline-block text-sm text-brand hover:underline">Back to sign in</Link>
    </div>
  );
}

export function NewPasswordForm({ redirectTo }: { redirectTo?: string }) {
  const { pending, errors, run } = useFormAction();
  const router = useRouter();
  return (
    <form noValidate className="space-y-4" onSubmit={(e) => {
      e.preventDefault();
      const form = e.currentTarget;
      const input = readForm(form);
      run(() => updatePassword(input), () => {
        toast.success("Password changed");
        form.reset();
        if (redirectTo) router.push(redirectTo);
      });
    }}>
      <FormErrors errors={errors}>
        <TextField name="password" label="New password" type="password" autoComplete="new-password" />
        <TextField name="confirm" label="Confirm new password" type="password" autoComplete="new-password" />
        <SubmitButton pending={pending}>Change password</SubmitButton>
      </FormErrors>
    </form>
  );
}
