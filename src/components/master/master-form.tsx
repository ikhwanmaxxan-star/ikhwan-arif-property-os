"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ClipboardPaste, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { Panel } from "@/components/shared/display";
import { AreaField, FormErrors, MoneyField, readForm, SelectField, SubmitButton, TextField, useFormAction } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { saveListing } from "@/lib/actions/master";
import * as C from "@/lib/constants";
import { AREAS, parseListing } from "@/lib/listing-text";
import type { MasterRow } from "@/lib/types";

const grid = "grid gap-4 sm:grid-cols-2 lg:grid-cols-3";
const yn = (v: boolean | null | undefined) => (v == null ? "" : v ? "Yes" : "No");

export function MasterForm({ listing: p, areas, sources }: { listing?: MasterRow; areas: string[]; sources: string[] }) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const again = useRef(false);
  const { pending, errors, setErrors, run } = useFormAction();
  const [pasted, setPasted] = useState("");
  const [review, setReview] = useState<string[] | null>(null);
  const d = (k: keyof MasterRow) => (p?.[k] ?? "") as string | number;
  const t = (name: keyof MasterRow & string, label: string, more: Partial<React.ComponentProps<typeof TextField>> = {}) => <TextField name={name} label={label} defaultValue={d(name)} {...more} />;
  const s = (name: keyof MasterRow & string, label: string, options: readonly string[]) => <SelectField name={name} label={label} options={options} placeholder="Unknown" defaultValue={d(name)} />;
  const n = { inputMode: "decimal" as const };

  const fill = () => {
    const f = form.current;
    if (!f || !pasted.trim()) return void toast.error("Paste the listing text first.");
    const r = parseListing(pasted);
    f.reset();
    setErrors({});
    for (const [k, v] of Object.entries(r.fields)) {
      const el = f.elements.namedItem(k);
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) el.value = v;
    }
    setReview(r.review);
    toast.success(`${Object.keys(r.fields).length} details filled in. Check them before saving.`);
  };

  return (
    <div className="space-y-5 pb-20">
      {!p && (
        <Panel title="Paste a listing">
          <Textarea aria-label="Listing text" rows={5} value={pasted} onChange={(e) => setPasted(e.target.value)} placeholder={"DS Terrace Kajang, 22x70, FH, 4R3B\nRM650K nego, COA welcome\nContact Aminah 012-345 6789"} className="bg-card" />
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Button type="button" onClick={fill}><ClipboardPaste />Fill the form</Button>
            <p className="text-[13px] text-muted-foreground">Reads English, Malay and agent shorthand. Whatever the text does not say stays blank.</p>
          </div>
          {review && review.length > 0 && (
            <div role="status" className="mt-4 rounded-lg bg-warn-soft px-4 py-3 text-sm text-warn">
              <p className="flex items-center gap-2 font-medium"><TriangleAlert className="size-4" />Please check</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-6">{review.map((x) => <li key={x}>{x}</li>)}</ul>
            </div>
          )}
        </Panel>
      )}
      <form ref={form} noValidate className="space-y-5" onSubmit={(e) => {
        e.preventDefault();
        const input = readForm(e.currentTarget);
        run(() => saveListing(p?.id ?? null, input), (r) => {
          toast.success(p ? `${r.code} updated` : `${r.code} added`);
          if (again.current) { form.current?.reset(); setPasted(""); setReview(null); window.scrollTo({ top: 0 }); router.refresh(); }
          else { router.push(`/master/${r.id}`); router.refresh(); }
        });
      }}>
        <FormErrors errors={errors}>
          <Panel title="Property">
            <div className={grid}>
              {t("title", "Property name", { required: true, className: "sm:col-span-2 lg:col-span-3" })}
              <SelectField name="transaction_type" label="Sale or rent" required options={C.TRANSACTION_TYPES} defaultValue={p?.transaction_type ?? "For Sale"} />
              {s("category", "Property type", C.MASTER_CATEGORIES)}{t("subtype", "Subtype", { placeholder: "Cluster, duplex, superlink" })}
              <MoneyField name="asking_price" label="Asking price" defaultValue={d("asking_price")} />
              <MoneyField name="rental_price" label="Rental per month" defaultValue={d("rental_price")} />
              <SelectField name="negotiable" label="Negotiable" options={["Yes", "No"]} placeholder="Unknown" defaultValue={yn(p?.negotiable)} />
            </div>
          </Panel>
          <Panel title="Location">
            <div className={grid}>
              {t("project_name", "Project name")}{t("area", "Area", { list: "master-areas", placeholder: "Cheras" })}{s("state", "State", C.STATES)}
              <datalist id="master-areas">{[...new Set([...areas, ...Object.keys(AREAS)])].map((a) => <option key={a} value={a} />)}</datalist>
              {t("district", "District")}{t("city", "City")}{t("street", "Street")}{t("postcode", "Postcode", { inputMode: "numeric", maxLength: 5 })}
              {t("full_address", "Full address")}{t("maps_url", "Google Maps link", { type: "url", placeholder: "https://" })}
            </div>
          </Panel>
          <Panel title="Details">
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              {t("built_up_sqft", "Built-up size", { ...n, suffix: "sqft" })}{t("land_sqft", "Land size", { ...n, suffix: "sqft" })}{t("land_dimensions", "Land dimensions", { placeholder: "22 x 70" })}{t("storeys", "Storeys", n)}
              {t("bedrooms", "Bedrooms", n)}{t("bathrooms", "Bathrooms", n)}{t("parking", "Car parks", n)}{t("floor_level", "Floor level")}
              {s("furnishing", "Furnishing", C.FURNISHINGS)}{s("renovation", "Renovation", C.RENOVATIONS)}{s("condition", "Condition", C.CONDITIONS)}{s("lot_position", "Lot position", C.LOT_POSITIONS)}
              {s("tenure", "Tenure", C.TENURES)}{t("lease_expiry", "Lease expiry year", { inputMode: "numeric", maxLength: 4 })}{s("bumi_status", "Bumi status", C.BUMI_STATUSES)}{s("title_type", "Title", C.TITLE_TYPES)}
              {t("facing", "Facing")}
              <MoneyField name="maintenance_fee" label="Maintenance fee" defaultValue={d("maintenance_fee")} />
              <MoneyField name="advertised_market_value" label="Advertised value" defaultValue={d("advertised_market_value")} hint="As claimed in the ad" />
              <MoneyField name="estimated_market_value" label="Checked value" defaultValue={d("estimated_market_value")} hint="Your own or a valuer's figure" />
            </div>
          </Panel>
          <Panel title="Agent and permission">
            <div className={grid}>
              {t("agent_name", "Agent name", { autoComplete: "off" })}{t("agent_phone", "Agent phone", { type: "tel", autoComplete: "off" })}{t("agent_ren", "Agent REN", { autoComplete: "off" })}{t("agency_name", "Agency", { autoComplete: "off" })}
              <SelectField name="owner_direct" label="Direct from owner" options={["Yes", "No"]} placeholder="Unknown" defaultValue={yn(p?.owner_direct)} />
              {t("commission", "Commission sharing", { placeholder: "50:50" })}
              <SelectField name="coa_status" label="Co-agency" options={C.COA_STATUSES} defaultValue={p?.coa_status ?? "Unknown"} />
              <SelectField name="ad_permission" label="Advertising permission" options={C.AD_PERMISSIONS} defaultValue={p?.ad_permission ?? "Unknown"} hint="Separate from co-agency. Ask the agent." />
              <SelectField name="availability" label="Availability" options={C.AVAILABILITIES} defaultValue={p?.availability ?? "Unverified"} />
            </div>
          </Panel>
          <Panel title="Source">
            <div className={grid}>
              {t("source_channel", "Telegram channel or source", { list: "master-sources" })}
              <datalist id="master-sources">{sources.map((x) => <option key={x} value={x} />)}</datalist>
              {t("source_url", "Original message link", { type: "url", placeholder: "https://t.me/" })}{t("posted_on", "Date posted", { type: "date" })}{t("video_url", "Video link", { type: "url", placeholder: "https://" })}
              <AreaField name="description" label="Original description" rows={6} defaultValue={d("description")} hint="For your reference and for searching. Never included when you copy details." className="sm:col-span-2 lg:col-span-3" />
            </div>
          </Panel>
        </FormErrors>
        <div className="fixed inset-x-0 bottom-14 z-20 border-t bg-card/95 backdrop-blur lg:bottom-0 lg:left-(--nav)">
          <div className="mx-auto flex max-w-7xl items-center justify-end gap-2 px-4 max-[359px]:*:px-2.5 py-3 sm:px-6 lg:px-8">
            <Button type="button" variant="outline" asChild><Link href={p ? `/master/${p.id}` : "/master"}>Cancel</Link></Button>
            {!p && <SubmitButton pending={pending} variant="outline" onClick={() => { again.current = true; }}>Save and add next</SubmitButton>}
            <SubmitButton pending={pending} onClick={() => { again.current = false; }}>{p ? "Save changes" : "Save"}</SubmitButton>
          </div>
        </div>
      </form>
    </div>
  );
}
