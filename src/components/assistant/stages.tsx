"use client";

import { useState } from "react";
import { UserPlus } from "lucide-react";
import { toast } from "sonner";
import { AreaField, FormErrors, readForm, SelectField, SubmitButton, TextField, useFormAction } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { NativeSelect } from "@/components/ui/native-select";
import { addOwnerLead, saveNote, setStage } from "@/lib/actions/assistant";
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
