"use client";

import { useState } from "react";
import Link from "next/link";
import { Link2, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { NativeSelect } from "@/components/ui/native-select";
import { linkPropertyLead, unlink, updateLink } from "@/lib/actions/work";
import { RELATIONSHIP_TYPES } from "@/lib/constants";
import { ConfirmDelete } from "./confirm-delete";
import { EmptyState, Panel, StatusBadge } from "./display";
import { FormErrors, readForm, SelectField, SubmitButton, useFormAction } from "./form";
import { RecordPicker } from "./record-picker";

export type LinkedRecord = { linkId: string; relationship: string; id: string; title: string; hint: string; status: string };

/** Linked leads on a property, or linked properties on a lead. */
export function LinkPanel({ find, ownerId, items, defaultType = "Interested" }: { find: "lead" | "property"; ownerId: string; items: LinkedRecord[]; defaultType?: string }) {
  const [open, setOpen] = useState(false);
  const { pending, errors, run } = useFormAction();
  const change = useFormAction();
  const noun = find === "lead" ? "lead" : "property";
  const plural = find === "lead" ? "leads" : "properties";
  return (
    <Panel title={`Linked ${plural}`} bodyClass="px-5 py-1" action={
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild><Button size="sm" variant="ghost"><Plus />Link {noun}</Button></DialogTrigger>
        <DialogContent className="sm:max-w-md">
          <form noValidate onSubmit={(e) => {
            e.preventDefault();
            const input = { ...readForm(e.currentTarget), [find === "lead" ? "property_id" : "lead_id"]: ownerId };
            run(() => linkPropertyLead(input), () => { toast.success("Linked"); setOpen(false); });
          }}>
            <DialogHeader>
              <DialogTitle>Link a {noun}</DialogTitle>
              <DialogDescription>The link appears on both records and in the lead&apos;s timeline.</DialogDescription>
            </DialogHeader>
            <FormErrors errors={errors}>
              <div className="my-5 space-y-4">
                <RecordPicker kind={find} name={`${find}_id`} label={find === "lead" ? "Lead" : "Property"} required error={errors[`${find}_id`]} />
                <SelectField name="relationship_type" label="Relationship" options={RELATIONSHIP_TYPES} defaultValue={defaultType} />
              </div>
            </FormErrors>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <SubmitButton pending={pending}>Link {noun}</SubmitButton>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    }>
      {items.length === 0 ? <EmptyState compact icon={Link2} title={`No linked ${plural}`} /> : (
        <ul className="divide-y">
          {items.map((r) => (
            <li key={r.linkId} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
              <div className="min-w-40 flex-1">
                <Link href={`/${plural}/${r.id}`} className="block truncate text-sm font-medium hover:underline">{r.title}</Link>
                <span className="block truncate text-xs text-muted-foreground">{r.hint}</span>
              </div>
              <StatusBadge value={r.status} />
              <NativeSelect size="sm" aria-label={`Relationship with ${r.title}`} value={r.relationship} disabled={change.pending}
                onChange={(e) => { const v = e.target.value; change.run(() => updateLink(r.linkId, v), () => { toast.success("Relationship updated"); }); }}>
                {RELATIONSHIP_TYPES.map((t) => <option key={t}>{t}</option>)}
              </NativeSelect>
              <ConfirmDelete title="Remove this link?" description="Both records are kept. Only the connection between them is removed." action={() => unlink(r.linkId)} success="Link removed" confirmLabel="Remove link"
                trigger={<button type="button" aria-label={`Unlink ${r.title}`} className="rounded-md p-1.5 text-muted-foreground hover:bg-accent"><X className="size-4" /></button>} />
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
