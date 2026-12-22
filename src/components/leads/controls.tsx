"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { MessageCircle, PhoneCall, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDelete } from "@/components/shared/confirm-delete";
import { AreaField, FormErrors, readForm, SelectField, SubmitButton, TextField, useFormAction } from "@/components/shared/form";
import { RecordPicker } from "@/components/shared/record-picker";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { NativeSelect } from "@/components/ui/native-select";
import { addNote, deleteActivity, deleteLead, deleteNote, logActivity, updateLeadField } from "@/lib/actions/leads";
import * as C from "@/lib/constants";
import { toLocalInput, whatsappUrl } from "@/lib/format";
import type { LeadRow } from "@/lib/types";

export function LeadSelect({ id, field, value }: { id: string; field: "status" | "classification"; value: string }) {
  const { pending, run } = useFormAction();
  const options = field === "status" ? C.LEAD_STATUSES : C.CLASSIFICATIONS;
  return (
    <NativeSelect aria-label={field === "status" ? "Lead status" : "Classification"} className="bg-card" value={value} disabled={pending}
      onChange={(e) => { const v = e.target.value; run(() => updateLeadField(id, field, v), () => { toast.success(`Lead marked as ${v}`); }); }}>
      {options.map((s) => <option key={s}>{s}</option>)}
    </NativeSelect>
  );
}

export function DeleteLead({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  return (
    <ConfirmDelete title={`Delete ${name}?`} description="The lead's notes, communication history and follow-ups will be permanently removed. Linked properties are kept."
      action={() => deleteLead(id)} success="Lead deleted" onDone={() => router.replace("/leads")} />
  );
}

export const DeleteEntry = ({ id, kind }: { id: string; kind: "note" | "activity" }) => (
  <ConfirmDelete title={`Delete this ${kind === "note" ? "note" : "record"}?`} description="It will be permanently removed from this lead." action={() => (kind === "note" ? deleteNote(id) : deleteActivity(id))}
    trigger={<button type="button" aria-label={`Delete ${kind === "note" ? "note" : "record"}`} className="-my-1 rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-destructive"><Trash2 className="size-3.5" /></button>} />
);

export function NoteForm({ leadId }: { leadId: string }) {
  const { pending, errors, run } = useFormAction();
  return (
    <form noValidate className="space-y-2" onSubmit={(e) => {
      e.preventDefault();
      const form = e.currentTarget;
      const input = { ...readForm(form), lead_id: leadId };
      run(() => addNote(input), () => { form.reset(); toast.success("Note added"); });
    }}>
      <FormErrors errors={errors}><AreaField name="body" label="Add a note" rows={2} placeholder="Private, only you can see this" /></FormErrors>
      <div className="flex justify-end"><SubmitButton pending={pending} size="sm">Add note</SubmitButton></div>
    </form>
  );
}

/** Logs a contact. In WhatsApp mode it also opens the chat with the message filled in. */
export function ContactDialog({ lead, mode, agent }: { lead: Pick<LeadRow, "id" | "full_name" | "phone" | "whatsapp" | "status">; mode: "whatsapp" | "log"; agent?: string }) {
  const [open, setOpen] = useState(false);
  const wa = mode === "whatsapp";
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{wa ? <Button><MessageCircle />WhatsApp</Button> : <Button variant="outline"><PhoneCall />Log contact</Button>}</DialogTrigger>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
        <ContactForm lead={lead} wa={wa} agent={agent} close={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

function ContactForm({ lead, wa, agent, close }: { lead: Pick<LeadRow, "id" | "full_name" | "phone" | "whatsapp" | "status">; wa: boolean; agent?: string; close: () => void }) {
  const { pending, errors, run } = useFormAction();
  const [now] = useState(() => toLocalInput(new Date()));
  const number = lead.whatsapp || lead.phone;
  return (
    <form noValidate onSubmit={(e) => {
      e.preventDefault();
      const input: Record<string, unknown> = { ...readForm(e.currentTarget), lead_id: lead.id };
      if (wa) {
        Object.assign(input, { activity_type: "WhatsApp", direction: "Outgoing", occurred_at: toLocalInput(new Date()) });
        // Opened inside the click so the browser does not block it as a pop-up
        if (String(input.summary).trim()) window.open(whatsappUrl(number, String(input.summary)), "_blank", "noopener,noreferrer");
      }
      run(() => logActivity(input), () => { toast.success(wa ? "WhatsApp follow-up recorded" : "Contact recorded"); close(); });
    }}>
      <DialogHeader>
        <DialogTitle>{wa ? `WhatsApp ${lead.full_name}` : `Log contact with ${lead.full_name}`}</DialogTitle>
        <DialogDescription>{wa ? `Opens a chat with ${number}. You press send in WhatsApp; the message is saved to this lead's history.` : "Record a call, message, meeting or viewing."}</DialogDescription>
      </DialogHeader>
      <FormErrors errors={errors}>
        <div className="my-5 grid gap-4 sm:grid-cols-2">
          {!wa && <>
            <SelectField name="activity_type" label="Type" options={C.CONTACT_ACTIVITIES} defaultValue="Call" />
            <SelectField name="direction" label="Direction" options={C.DIRECTIONS} />
            <TextField name="occurred_at" label="When" type="datetime-local" defaultValue={now} className="sm:col-span-2" />
          </>}
          <AreaField name="summary" label={wa ? "Message" : "What was discussed"} required rows={wa ? 5 : 3} autoFocus className="sm:col-span-2"
            defaultValue={wa ? `Hi ${lead.full_name}, this is ${agent || "your property agent"}. ` : ""} />
          <RecordPicker kind="property" name="property_id" label="About property" error={errors.property_id} />
          <SelectField name="new_status" label="Update lead status" placeholder={`Keep as ${lead.status}`} options={C.LEAD_STATUSES.filter((s) => s !== lead.status)} defaultValue={lead.status === "New" ? "Contacted" : ""} />
          <TextField name="next_follow_up" label="Next follow-up (optional)" type="datetime-local" hint="Creates a reminder" className="sm:col-span-2" />
        </div>
      </FormErrors>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={close}>Cancel</Button>
        <SubmitButton pending={pending}>{wa ? "Open WhatsApp and record" : "Save record"}</SubmitButton>
      </DialogFooter>
    </form>
  );
}
