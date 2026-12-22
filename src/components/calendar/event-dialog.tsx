"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDelete } from "@/components/shared/confirm-delete";
import { AreaField, FormErrors, readForm, SelectField, SubmitButton, TextField, useFormAction } from "@/components/shared/form";
import { RecordPicker } from "@/components/shared/record-picker";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { deleteEvent, saveEvent } from "@/lib/actions/work";
import { EVENT_TYPES } from "@/lib/constants";
import { addDays, fromLocalInput, isoDay, toLocalInput } from "@/lib/format";
import type { EventRow, PickerOption } from "@/lib/types";

export type CalendarEvent = EventRow & {
  leads: { full_name: string; code: string } | null;
  properties: { title: string; code: string } | null;
};
type Props = {
  event?: CalendarEvent; start?: string; lead?: PickerOption | null; property?: PickerOption | null; type?: string;
  trigger?: React.ReactNode; open?: boolean; onOpenChange?: (o: boolean) => void;
};

export function EventDialog({ trigger, open, onOpenChange, ...rest }: Props) {
  const [own, setOwn] = useState(false);
  const isOpen = open ?? own;
  const setOpen = onOpenChange ?? setOwn;
  return (
    <Dialog open={isOpen} onOpenChange={setOpen}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
        <EventForm {...rest} close={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

const plus = (local: string, ms: number) => toLocalInput(new Date(Date.parse(fromLocalInput(local)) + ms));

function EventForm({ event, start, lead, property, type, close }: Omit<Props, "trigger" | "open" | "onOpenChange"> & { close: () => void }) {
  const { pending, errors, run } = useFormAction();
  const first = event ? toLocalInput(event.starts_at) : (start ?? `${addDays(isoDay(), 1)}T10:00`);
  const [starts, setStarts] = useState(first);
  const [ends, setEnds] = useState(event ? toLocalInput(event.ends_at) : plus(first, 3_600_000));
  const leadOpt = event?.lead_id && event.leads ? { id: event.lead_id, label: event.leads.full_name, hint: event.leads.code } : lead;
  const propOpt = event?.property_id && event.properties ? { id: event.property_id, label: event.properties.title, hint: event.properties.code } : property;

  // Moving the start keeps the duration.
  const moveStart = (v: string) => {
    if (v && starts && ends) {
      const length = Date.parse(fromLocalInput(ends)) - Date.parse(fromLocalInput(starts));
      setEnds(plus(v, length > 0 ? length : 3_600_000));
    }
    setStarts(v);
  };
  return (
    <form noValidate onSubmit={(e) => {
      e.preventDefault();
      const input = readForm(e.currentTarget);
      run(() => saveEvent(event?.id ?? null, input), () => { toast.success(event ? "Event updated" : "Event added"); close(); });
    }}>
      <DialogHeader>
        <DialogTitle>{event ? "Edit event" : "New event"}</DialogTitle>
        <DialogDescription>Times are in Malaysian time.</DialogDescription>
      </DialogHeader>
      <FormErrors errors={errors}>
        <div className="my-5 grid gap-4 sm:grid-cols-2">
          <TextField name="title" label="Title" required autoFocus defaultValue={event?.title ?? ""} placeholder="Viewing with buyer" className="sm:col-span-2" />
          <SelectField name="event_type" label="Type" options={EVENT_TYPES} defaultValue={event?.event_type ?? type ?? "Buyer Viewing"} className="sm:col-span-2" />
          <TextField name="starts_at" label="Starts" required type="datetime-local" value={starts} onChange={(e) => moveStart(e.target.value)} />
          <TextField name="ends_at" label="Ends" required type="datetime-local" value={ends} onChange={(e) => setEnds(e.target.value)} />
          <RecordPicker kind="lead" name="lead_id" label="Related lead" initial={leadOpt} error={errors.lead_id} />
          <RecordPicker kind="property" name="property_id" label="Related property" initial={propOpt} error={errors.property_id} />
          <TextField name="location" label="Location" defaultValue={event?.location ?? ""} className="sm:col-span-2" />
          <AreaField name="notes" label="Notes" defaultValue={event?.notes ?? ""} className="sm:col-span-2" />
        </div>
      </FormErrors>
      <DialogFooter>
        {event && (
          <ConfirmDelete title="Delete this event?" description={`"${event.title}" will be permanently removed from your calendar.`} action={() => deleteEvent(event.id)} success="Event deleted" onDone={close}
            trigger={<Button type="button" variant="ghost" className="text-destructive hover:text-destructive sm:mr-auto"><Trash2 />Delete</Button>} />
        )}
        <Button type="button" variant="outline" onClick={close}>Cancel</Button>
        <SubmitButton pending={pending}>{event ? "Save changes" : "Add event"}</SubmitButton>
      </DialogFooter>
    </form>
  );
}
