"use client";

import { toast } from "sonner";
import { FormErrors, readForm, SubmitButton, TextField, useFormAction } from "@/components/shared/form";
import { saveProfile } from "@/lib/actions/work";
import type { Profile } from "@/lib/types";

export function ProfileForm({ profile: p }: { profile: Profile }) {
  const { pending, errors, run } = useFormAction();
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); const input = readForm(e.currentTarget); run(() => saveProfile(input), () => { toast.success("Settings saved"); }); }}>
      <FormErrors errors={errors}>
        <h3 className="mb-1 text-sm font-medium">Agent details</h3>
        <p className="mb-4 text-sm text-muted-foreground">Added to the listing details you copy or share, and to WhatsApp greetings.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField name="full_name" label="Full name" required defaultValue={p.full_name} />
          <TextField name="phone" label="Phone number" type="tel" defaultValue={p.phone ?? ""} />
          <TextField name="agency_name" label="Agency" defaultValue={p.agency_name ?? ""} />
          <TextField name="ren_number" label="REN number" defaultValue={p.ren_number ?? ""} placeholder="REN 12345" />
        </div>
        <h3 className="mt-7 mb-1 text-sm font-medium">Loan estimate</h3>
        <p className="mb-4 text-sm text-muted-foreground">Used by the monthly installment calculator. Set these to the current bank offer.</p>
        <div className="grid gap-4 sm:grid-cols-3">
          <TextField name="loan_margin" label="Loan margin" suffix="%" inputMode="decimal" defaultValue={p.loan_margin} />
          <TextField name="loan_interest_rate" label="Interest rate" suffix="% p.a." inputMode="decimal" defaultValue={p.loan_interest_rate} />
          <TextField name="loan_tenure_years" label="Tenure" suffix="years" inputMode="numeric" defaultValue={p.loan_tenure_years} />
        </div>
        <SubmitButton pending={pending} className="mt-6">Save settings</SubmitButton>
      </FormErrors>
    </form>
  );
}
