"use client";

import { toast } from "sonner";
import { FormErrors, readForm, SubmitButton, TextField, useFormAction } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import { saveRules } from "@/lib/actions/grades";
import { RULE_FIELDS, type Rules } from "@/lib/grading";

export function RulesForm({ rules, changed }: { rules: Rules; changed: boolean }) {
  const { pending, errors, run } = useFormAction(), groups = [...new Set(RULE_FIELDS.map((f) => f.group))];
  return (
    <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); const v = readForm(e.currentTarget); run(() => saveRules(v), () => { toast.success("Grade limits saved"); }); }}>
      <p className="text-sm text-muted-foreground">A listing needs both limits of a grade, and Medium or High confidence. New limits are used from the next search or Reanalyse.</p>
      <FormErrors errors={errors}>{groups.map((g) => (
        <fieldset key={g}><legend className="mb-2 text-sm font-semibold">{g}</legend><div className="grid gap-4 sm:grid-cols-2">{RULE_FIELDS.filter((f) => f.group === g).map((f) => (
          <TextField key={f.key} name={f.key} label={f.label} inputMode="decimal" autoComplete="off" required defaultValue={rules[f.key].toLocaleString("en-MY")} {...(f.unit === "RM" ? { prefix: "RM" } : f.unit ? { suffix: f.unit } : {})} />
        ))}</div></fieldset>
      ))}</FormErrors>
      <div className="flex flex-wrap gap-2"><SubmitButton pending={pending}>Save limits</SubmitButton>{changed && <Button type="button" variant="ghost" disabled={pending} onClick={() => run(() => saveRules(null), () => { toast.success("Back to the usual limits"); })}>Use the usual limits</Button>}</div>
    </form>
  );
}
