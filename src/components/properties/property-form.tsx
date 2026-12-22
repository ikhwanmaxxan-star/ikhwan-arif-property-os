"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Calculator } from "lucide-react";
import { toast } from "sonner";
import { Panel, StatusBadge } from "@/components/shared/display";
import { AreaField, FormErrors, MoneyField, readForm, SelectField, SubmitButton, TextField, useFormAction } from "@/components/shared/form";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { saveProperty, type Duplicate } from "@/lib/actions/properties";
import * as C from "@/lib/constants";
import { isoDay, monthlyInstallment } from "@/lib/format";
import { uploadPhotos } from "@/lib/photos";
import type { Profile, PropertyRow, SignedImage } from "@/lib/types";
import { PhotoField } from "./photo-field";

const grid = "grid gap-4 sm:grid-cols-2 lg:grid-cols-3";
type Loan = Pick<Profile, "loan_margin" | "loan_interest_rate" | "loan_tenure_years">;

export function PropertyForm({ property: p, images = [], areas, loan }: { property?: PropertyRow; images?: SignedImage[]; areas: string[]; loan: Loan }) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const { pending, errors, run } = useFormAction();
  const [txn, setTxn] = useState(p?.transaction_type ?? "For Sale");
  const [staged, setStaged] = useState<File[]>([]);
  const [progress, setProgress] = useState<string | null>(null);
  const [duplicates, setDuplicates] = useState<Duplicate[] | null>(null);
  const d = (v: string | number | null | undefined) => v ?? "";

  const submit = (force: boolean) => {
    if (!form.current) return;
    const input = readForm(form.current);
    run(() => saveProperty(p?.id ?? null, input, force), async (r) => {
      if (r.duplicates) return setDuplicates(r.duplicates);
      setDuplicates(null);
      if (staged.length) {
        try {
          setProgress(`Uploading 1 of ${staged.length}`);
          const failed = await uploadPhotos(r.id, staged, (n) => n < staged.length && setProgress(`Uploading ${n + 1} of ${staged.length}`));
          if (failed.length) toast.error(`Listing saved, but ${failed.length} photo(s) did not upload: ${failed.join(", ")}. Edit the listing to try again.`, { duration: 10_000 });
        } catch (e) {
          toast.error(`Listing saved, but photos did not upload. ${e instanceof Error ? e.message : ""}`);
        }
        setProgress(null);
      }
      toast.success(p ? `${r.code} updated` : `${r.code} added`);
      router.push(`/properties/${r.id}`);
      router.refresh();
    });
  };

  const estimate = () => {
    const f = form.current;
    if (!f) return;
    const price = Number((f.elements.namedItem("asking_price") as HTMLInputElement).value.replace(/[^\d.]/g, ""));
    if (!price) return toast.error("Enter the asking price first.");
    (f.elements.namedItem("monthly_installment") as HTMLInputElement).value =
      monthlyInstallment(price, loan.loan_margin, loan.loan_interest_rate, loan.loan_tenure_years).toFixed(2);
  };

  return (
    <form ref={form} noValidate className="space-y-5 pb-20" onSubmit={(e) => { e.preventDefault(); submit(false); }}>
      <FormErrors errors={errors}>
        <Panel title="Basic information">
          <div className={grid}>
            <TextField name="title" label="Property title" required defaultValue={d(p?.title)} placeholder="Residensi Harmoni, corner unit with KLCC view" className="sm:col-span-2 lg:col-span-3" autoFocus={!p} />
            <SelectField name="transaction_type" label="Transaction type" required options={C.TRANSACTION_TYPES} value={txn} onChange={(e) => setTxn(e.target.value)} />
            <SelectField name="category" label="Property category" required options={C.CATEGORIES} placeholder="Choose category" defaultValue={d(p?.category)} />
            <SelectField name="property_type" label="Property type" required options={C.PROPERTY_TYPES} defaultValue={p?.property_type ?? "Residential"} />
            <SelectField name="market_segment" label="Market segment" options={C.MARKET_SEGMENTS} defaultValue={p?.market_segment ?? "Subsale"} />
            <SelectField name="property_status" label="Property status" options={C.PROPERTY_STATUSES} defaultValue={p?.property_status ?? "Available"} />
          </div>
        </Panel>
        <Panel title="Pricing">
          <div className={grid}>
            <MoneyField name="asking_price" label="Asking price" required={txn !== "For Rent"} defaultValue={d(p?.asking_price)} />
            <MoneyField name="rental_price" label="Rental price per month" required={txn !== "For Sale"} defaultValue={d(p?.rental_price)} />
            <MoneyField name="expected_price" label="Expected selling price" defaultValue={d(p?.expected_price)} />
            <MoneyField name="market_value" label="Estimated market value" defaultValue={d(p?.market_value)} />
            <MoneyField name="monthly_installment" label="Estimated monthly installment" defaultValue={d(p?.monthly_installment)}
              hint={<button type="button" onClick={estimate} className="inline-flex items-center gap-1 text-brand hover:underline"><Calculator className="size-3" />Estimate: {loan.loan_margin}% loan, {loan.loan_interest_rate}%, {loan.loan_tenure_years} years</button>} />
            <MoneyField name="maintenance_fee" label="Maintenance fee per month" defaultValue={d(p?.maintenance_fee)} />
          </div>
        </Panel>
        <Panel title="Location">
          <div className={grid}>
            <TextField name="project_name" label="Project name" defaultValue={d(p?.project_name)} />
            <TextField name="building_name" label="Building name" defaultValue={d(p?.building_name)} />
            <TextField name="street" label="Street" defaultValue={d(p?.street)} />
            <TextField name="area" label="Area" required defaultValue={d(p?.area)} list="known-areas" placeholder="Cheras" />
            <datalist id="known-areas">{areas.map((a) => <option key={a} value={a} />)}</datalist>
            <TextField name="city" label="City" defaultValue={d(p?.city)} />
            <SelectField name="state" label="State" required options={C.STATES} placeholder="Choose state" defaultValue={d(p?.state)} />
            <TextField name="postcode" label="Postcode" inputMode="numeric" maxLength={5} defaultValue={d(p?.postcode)} />
            <TextField name="full_address" label="Full address" defaultValue={d(p?.full_address)} hint="Private. Left out when you share the listing." className="sm:col-span-2" />
          </div>
        </Panel>
        <Panel title="Property details">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <TextField name="built_up_sqft" label="Built-up size" suffix="sqft" inputMode="decimal" defaultValue={d(p?.built_up_sqft)} />
            <TextField name="land_sqft" label="Land size" suffix="sqft" inputMode="decimal" defaultValue={d(p?.land_sqft)} />
            <TextField name="bedrooms" label="Bedrooms" inputMode="numeric" defaultValue={d(p?.bedrooms)} />
            <TextField name="bathrooms" label="Bathrooms" inputMode="numeric" defaultValue={d(p?.bathrooms)} />
            <TextField name="parking" label="Parking" inputMode="numeric" defaultValue={d(p?.parking)} />
            <TextField name="floor_level" label="Floor level" defaultValue={d(p?.floor_level)} />
            <SelectField name="furnishing" label="Furnishing" options={C.FURNISHINGS} placeholder="Not set" defaultValue={d(p?.furnishing)} />
            <SelectField name="condition" label="Condition" options={C.CONDITIONS} placeholder="Not set" defaultValue={d(p?.condition)} />
            <SelectField name="tenure" label="Tenure" options={C.TENURES} placeholder="Not set" defaultValue={d(p?.tenure)} />
            <SelectField name="title_type" label="Title type" options={C.TITLE_TYPES} placeholder="Not set" defaultValue={d(p?.title_type)} />
          </div>
        </Panel>
        <Panel title="Photos"><PhotoField saved={images} staged={staged} onStage={setStaged} /></Panel>
        <Panel title="Owner (private)">
          <div className={grid}>
            <TextField name="owner_name" label="Owner name" defaultValue={d(p?.owner_name)} autoComplete="off" />
            <TextField name="owner_phone" label="Owner phone" type="tel" defaultValue={d(p?.owner_phone)} autoComplete="off" />
            <TextField name="owner_email" label="Owner email" type="email" defaultValue={d(p?.owner_email)} autoComplete="off" />
            <SelectField name="ownership_verification" label="Ownership verification" options={C.VERIFICATIONS} defaultValue={p?.ownership_verification ?? "Not Verified"} />
          </div>
        </Panel>
        <Panel title="Marketing">
          <div className="grid gap-4 sm:grid-cols-2">
            <AreaField name="description" label="Property description" rows={6} defaultValue={d(p?.description)} className="sm:col-span-2" />
            <TextField name="video_url" label="Video link" type="url" placeholder="https://" defaultValue={d(p?.video_url)} />
            <TextField name="maps_url" label="Google Maps link" type="url" placeholder="https://" defaultValue={d(p?.maps_url)} />
            <SelectField name="listing_source" label="Listing source" options={C.LISTING_SOURCES} placeholder="Not set" defaultValue={d(p?.listing_source)} />
            <AreaField name="marketing_notes" label="Marketing notes" hint="Private. Left out when you share the listing." defaultValue={d(p?.marketing_notes)} className="sm:col-span-2" />
          </div>
        </Panel>
        <Panel title="Listing management">
          <div className={grid}>
            <SelectField name="listing_status" label="Listing status" options={C.LISTING_STATUSES} defaultValue={p?.listing_status ?? "Active"} hint="Becomes Expired or Closed automatically." />
            <TextField name="date_added" label="Date added" type="date" required defaultValue={p?.date_added ?? isoDay()} />
            <TextField name="expiry_date" label="Listing expiry date" type="date" defaultValue={d(p?.expiry_date)} />
          </div>
        </Panel>
      </FormErrors>
      <div className="fixed inset-x-0 bottom-14 z-20 border-t bg-card/95 backdrop-blur lg:bottom-0 lg:left-(--nav)">
        <div className="mx-auto flex max-w-7xl items-center justify-end gap-2 px-4 py-3 sm:px-6 lg:px-8">
          {progress && <span role="status" className="mr-auto text-sm text-muted-foreground">{progress}</span>}
          <Button type="button" variant="outline" asChild><Link href={p ? `/properties/${p.id}` : "/properties"}>Cancel</Link></Button>
          <SubmitButton pending={pending}>{p ? "Save changes" : "Save property"}</SubmitButton>
        </div>
      </div>
      <AlertDialog open={!!duplicates} onOpenChange={(o) => !o && setDuplicates(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>This may be a duplicate</AlertDialogTitle>
            <AlertDialogDescription>Similar listings are already in your database. Nothing has been saved yet.</AlertDialogDescription>
          </AlertDialogHeader>
          <ul className="divide-y rounded-lg border">
            {duplicates?.map((x) => (
              <li key={x.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                <span className="min-w-0">
                  <Link href={`/properties/${x.id}`} target="_blank" className="block truncate text-sm font-medium hover:underline">{x.title}</Link>
                  <span className="text-xs text-muted-foreground">{x.code} · {x.area} · {x.reason}</span>
                </span>
                <StatusBadge value={x.effective_status} />
              </li>
            ))}
          </ul>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Go back</AlertDialogCancel>
            <SubmitButton type="button" pending={pending} onClick={() => submit(true)}>Save anyway</SubmitButton>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </form>
  );
}
