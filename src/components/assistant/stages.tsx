"use client";

import { useState } from "react";
import { ExternalLink, Link2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { copyText } from "@/components/properties/controls";
import { AreaField, FormErrors, readForm, SelectField, SubmitButton, TextField, useFormAction } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { NativeSelect } from "@/components/ui/native-select";
import { addOwnerLead, saveNote, setStage } from "@/lib/actions/assistant";
import { newAdPage, setAdPage } from "@/lib/actions/ad-page";
import { OWNER_STAGES } from "@/lib/constants";
import { cn } from "@/lib/utils";

export function StagePicker({ id, name, stage, className }: { id: string; name: string; stage: string; className?: string }) {
  const { pending, run } = useFormAction();
  return (
    <NativeSelect aria-label={`Category of ${name}`} disabled={pending} value={stage} className={cn("bg-card", className)}
      onChange={(e) => { const next = e.target.value; run(() => setStage(id, next), () => { toast.success(`${name}: ${next}`); }); }}>
      {OWNER_STAGES.map((s) => <option key={s}>{s}</option>)}
    </NativeSelect>
  );
}

export function NoteForm({ id, note }: { id: string; note: string | null }) {
  const { pending, errors, run } = useFormAction();
  return (
    <FormErrors errors={errors}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); const f = e.currentTarget; run(() => saveNote(id, readForm(f)), () => { toast.success("Note saved"); }); }}>
        <AreaField name="note" label="Note" defaultValue={note ?? ""} rows={4} maxLength={2000} hint="Only you see this." />
        <SubmitButton pending={pending} variant="outline">Save note</SubmitButton>
      </form>
    </FormErrors>
  );
}

export function AddOwnerLead() {
  const [open, setOpen] = useState(false);
  const { pending, errors, run } = useFormAction();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button><UserPlus />Add lead</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Add a lead</DialogTitle><DialogDescription>For an owner who contacted you from an ad.</DialogDescription></DialogHeader>
        <FormErrors errors={errors}>
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); const f = e.currentTarget; run(() => addOwnerLead(readForm(f)), () => { setOpen(false); toast.success("Lead added"); }); }}>
            <TextField name="name" label="Name" required maxLength={160} autoComplete="off" />
            <TextField name="phone" label="Phone number" type="tel" required maxLength={30} autoComplete="off" />
            <SelectField name="stage" label="Category" options={OWNER_STAGES} defaultValue="Raw" />
            <AreaField name="note" label="Note" rows={3} maxLength={2000} hint="For example the property, the area and the price they want." />
            <SubmitButton pending={pending}>Save lead</SubmitButton>
          </form>
        </FormErrors>
      </DialogContent>
    </Dialog>
  );
}

/** The address that goes into the Facebook ad. */
export function AdPageLink({ url, active, phone, klOwner }: { klOwner: boolean; url: string | null; active: boolean; phone: boolean }) {
  const { pending, run } = useFormAction();
  return (
    <section aria-label="Link for your Facebook ad" className="mb-5 rounded-2xl bg-brand-soft p-4 text-accent-foreground">
      <h2 className="font-semibold">Link for your Facebook ad</h2>
      <p className="mt-0.5 text-[13px]">Put this link in your ad. Whoever taps it leaves a name and number, is recorded here as Raw, then goes to your WhatsApp.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {!url ? <Button disabled={pending} onClick={() => run(newAdPage, () => { toast.success("Link ready"); })}><Link2 />Create link</Button> : <>
          {active && <><Button onClick={() => copyText(url, "Link copied")}><Link2 />Copy link</Button>
            {klOwner && <Button variant="outline" className="bg-card" onClick={() => copyText(`${url}?owner=kl`, "KL ad link copied")}><Link2 />Copy KL ad link</Button>}
            <Button asChild variant="outline" className="bg-card"><a href={url} target="_blank" rel="noopener noreferrer"><ExternalLink />Open</a></Button></>}
          <Button variant="outline" className="bg-card" disabled={pending} onClick={() => run(() => setAdPage(!active), () => { toast.success(active ? "Link closed" : "Link open"); })}>{active ? "Close link" : "Open link again"}</Button>
        </>}
      </div>
      {url && active && klOwner && <p className="mt-3 text-sm">Use the KL ad link for sellers. It requires a property location and asks visitors before loading Meta Pixel.</p>}
      {url && !active && <p className="mt-3 text-sm text-warn">The link is closed. New leads from your ad are not recorded.</p>}
      {!phone && <p className="mt-3 text-sm text-warn">Add your phone number under Settings, so the page can open your WhatsApp.</p>}
    </section>
  );
}
