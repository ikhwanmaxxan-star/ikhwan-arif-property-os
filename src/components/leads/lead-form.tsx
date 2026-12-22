"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Panel } from "@/components/shared/display";
import { AreaField, FormErrors, MoneyField, readForm, SelectField, SubmitButton, TextField, useFormAction } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import { saveLead } from "@/lib/actions/leads";
import * as C from "@/lib/constants";
import { toLocalInput } from "@/lib/format";
import type { LeadRow } from "@/lib/types";
import { cn } from "@/lib/utils";

const grid = "grid gap-4 sm:grid-cols-2 lg:grid-cols-3";

export function LeadForm({ lead: l, category: initial }: { lead?: LeadRow; category?: string }) {
  const router = useRouter();
  const { pending, errors, run } = useFormAction();
  const [category, setCategory] = useState(l?.category ?? initial ?? "Buyer");
  const d = (v: string | number | null | undefined) => v ?? "";
  return (
    <form noValidate className="space-y-5 pb-20" onSubmit={(e) => {
      e.preventDefault();
      const input = { ...readForm(e.currentTarget), category };
      run(() => saveLead(l?.id ?? null, input), (r) => {
        toast.success(l ? `${r.code} updated` : `${r.code} added`);
        router.push(`/leads/${r.id}`);
        router.refresh();
      });
    }}>
      <FormErrors errors={errors}>
        <Panel title="Contact details">
          <div role="radiogroup" aria-label="Contact category" className="mb-5 inline-flex rounded-lg border bg-secondary p-1">
            {C.LEAD_CATEGORIES.map((c) => (
              <button key={c} type="button" role="radio" aria-checked={category === c} onClick={() => setCategory(c)}
                className={cn("rounded-md px-4 py-1.5 text-sm font-medium text-muted-foreground", category === c && "bg-card text-foreground shadow-sm")}>
                {c === "Owner" ? "Property owner" : c}
              </button>
            ))}
          </div>
          <div className={grid}>
            <TextField name="full_name" label="Full name" required defaultValue={d(l?.full_name)} autoFocus={!l} autoComplete="off" />
            <TextField name="phone" label="Phone number" required type="tel" defaultValue={d(l?.phone)} placeholder="012-345 6789" autoComplete="off" />
            <TextField name="whatsapp" label="WhatsApp number" type="tel" defaultValue={d(l?.whatsapp)} hint="Leave blank if same as phone" autoComplete="off" />
            <TextField name="email" label="Email" type="email" defaultValue={d(l?.email)} autoComplete="off" />
            <SelectField name="preferred_contact" label="Preferred contact method" options={C.CONTACT_METHODS} defaultValue={l?.preferred_contact ?? "WhatsApp"} />
          </div>
        </Panel>
        <Panel title="Lead status">
          <div className={grid}>
            <SelectField name="source" label="Lead source" required placeholder="Choose source" options={C.LEAD_SOURCES} defaultValue={d(l?.source)} />
            <SelectField name="classification" label="Classification" options={C.CLASSIFICATIONS} defaultValue={l?.classification ?? "Warm"} />
            <SelectField name="status" label="Status" options={C.LEAD_STATUSES} defaultValue={l?.status ?? "New"} />
          </div>
        </Panel>
        {category === "Buyer" && (
          <Panel title="Buyer requirements"><div className={grid}>
            <TextField name="preferred_location" label="Preferred location" defaultValue={d(l?.preferred_location)} placeholder="Cheras, Kajang" />
            <SelectField name="preferred_property_type" label="Preferred property type" placeholder="Any" options={C.CATEGORIES} defaultValue={d(l?.preferred_property_type)} />
            <SelectField name="purchase_timeline" label="Target purchase timeline" placeholder="Not set" options={C.TIMELINES} defaultValue={d(l?.purchase_timeline)} />
            <MoneyField name="budget_min" label="Minimum budget" defaultValue={d(l?.budget_min)} />
            <MoneyField name="budget_max" label="Maximum budget" defaultValue={d(l?.budget_max)} />
            <MoneyField name="loan_eligibility" label="Loan eligibility" defaultValue={d(l?.loan_eligibility)} />
            <TextField name="preferred_bedrooms" label="Preferred bedrooms" inputMode="numeric" defaultValue={d(l?.preferred_bedrooms)} />
            <TextField name="preferred_bathrooms" label="Preferred bathrooms" inputMode="numeric" defaultValue={d(l?.preferred_bathrooms)} />
            <SelectField name="financing_status" label="Financing status" placeholder="Not set" options={C.FINANCING_STATUSES} defaultValue={d(l?.financing_status)} />
          </div></Panel>
        )}
        {category === "Owner" && (
          <Panel title="Owner information"><div className={grid}>
            <TextField name="owner_property_address" label="Property address" defaultValue={d(l?.owner_property_address)} className="sm:col-span-2" />
            <SelectField name="owner_property_type" label="Property type" placeholder="Not set" options={C.CATEGORIES} defaultValue={d(l?.owner_property_type)} />
            <MoneyField name="owner_asking_price" label="Asking price" defaultValue={d(l?.owner_asking_price)} />
            <MoneyField name="owner_expected_price" label="Expected selling price" defaultValue={d(l?.owner_expected_price)} />
            <MoneyField name="owner_outstanding_loan" label="Outstanding loan (optional)" defaultValue={d(l?.owner_outstanding_loan)} />
            <TextField name="owner_reason" label="Reason for selling" defaultValue={d(l?.owner_reason)} />
            <SelectField name="owner_urgency" label="Urgency level" placeholder="Not set" options={C.LEVELS} defaultValue={d(l?.owner_urgency)} />
            <TextField name="owner_appointment_at" label="Appointment date" type="datetime-local" defaultValue={toLocalInput(l?.owner_appointment_at)} hint="Appears on your calendar" />
            <AreaField name="owner_valuation_notes" label="Property valuation notes" defaultValue={d(l?.owner_valuation_notes)} className="sm:col-span-2 lg:col-span-3" />
          </div></Panel>
        )}
        {category === "Tenant" && (
          <Panel title="Tenant requirements"><div className={grid}>
            <TextField name="preferred_location" label="Preferred location" defaultValue={d(l?.preferred_location)} />
            <MoneyField name="budget_max" label="Budget per month" defaultValue={d(l?.budget_max)} />
            <SelectField name="preferred_property_type" label="Property type" placeholder="Any" options={C.CATEGORIES} defaultValue={d(l?.preferred_property_type)} />
            <TextField name="move_in_date" label="Move-in date" type="date" defaultValue={d(l?.move_in_date)} />
            <TextField name="rental_duration_months" label="Rental duration" suffix="months" inputMode="numeric" defaultValue={d(l?.rental_duration_months)} />
            <SelectField name="furnishing_preference" label="Furnishing preference" placeholder="Not set" options={C.FURNISHING_PREFERENCES} defaultValue={d(l?.furnishing_preference)} />
          </div></Panel>
        )}
        <Panel title="Remarks"><AreaField name="remarks" label="Remarks" defaultValue={d(l?.remarks)} /></Panel>
      </FormErrors>
      <div className="fixed inset-x-0 bottom-14 z-20 border-t bg-card/95 backdrop-blur lg:bottom-0 lg:left-(--nav)">
        <div className="mx-auto flex max-w-7xl justify-end gap-2 px-4 py-3 sm:px-6 lg:px-8">
          <Button type="button" variant="outline" asChild><Link href={l ? `/leads/${l.id}` : "/leads"}>Cancel</Link></Button>
          <SubmitButton pending={pending}>{l ? "Save changes" : "Save lead"}</SubmitButton>
        </div>
      </div>
    </form>
  );
}
