"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDelete } from "@/components/shared/confirm-delete";
import { AreaField, FormErrors, readForm, SelectField, SubmitButton, TextField, useFormAction } from "@/components/shared/form";
import { RecordPicker } from "@/components/shared/record-picker";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { deleteTask, saveTask } from "@/lib/actions/work";
import { LEVELS } from "@/lib/constants";
import { addDays, isoDay, toLocalInput } from "@/lib/format";
import type { PickerOption, Task } from "@/lib/types";

type Props = {
  task?: Task; lead?: PickerOption | null; property?: PickerOption | null;
  trigger?: React.ReactNode; open?: boolean; onOpenChange?: (o: boolean) => void;
};

export function TaskDialog({ trigger, open, onOpenChange, ...rest }: Props) {
  const [own, setOwn] = useState(false);
  const isOpen = open ?? own;
  const setOpen = onOpenChange ?? setOwn;
  return (
    <Dialog open={isOpen} onOpenChange={setOpen}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
        <TaskForm {...rest} close={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

function TaskForm({ task, lead, property, close }: Omit<Props, "trigger" | "open" | "onOpenChange"> & { close: () => void }) {
  const { pending, errors, run } = useFormAction();
  const leadOpt = task?.lead_id ? { id: task.lead_id, label: task.lead_name ?? "", hint: task.lead_code ?? "" } : lead;
  const propOpt = task?.property_id ? { id: task.property_id, label: task.property_title ?? "", hint: task.property_code ?? "" } : property;
  const [due, setDue] = useState(task ? toLocalInput(task.due_at) : `${addDays(isoDay(), 1)}T10:00`);
  return (
    <form noValidate onSubmit={(e) => {
      e.preventDefault();
      const input = readForm(e.currentTarget);
      run(() => saveTask(task?.id ?? null, input), () => { toast.success(task ? "Follow-up updated" : "Follow-up added"); close(); });
    }}>
      <DialogHeader>
        <DialogTitle>{task ? `Edit ${task.code}` : "New follow-up"}</DialogTitle>
        <DialogDescription>{task ? "Change the details of this task." : "Set a reminder to contact a lead or act on a listing."}</DialogDescription>
      </DialogHeader>
      <FormErrors errors={errors}>
        <div className="my-5 grid gap-4 sm:grid-cols-2">
          <TextField name="title" label="Task" required autoFocus defaultValue={task?.title ?? (lead ? `Follow up with ${lead.label}` : "")} placeholder="Call to confirm viewing" className="sm:col-span-2" />
          <div className="min-w-0">
            <TextField name="due_at" label="Due" required type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} />
            <div className="mt-1.5 flex gap-1.5">
              {([["Today", 0], ["Tomorrow", 1], ["Next week", 7]] as const).map(([l, n]) => (
                <button key={l} type="button" className="rounded border px-1.5 py-0.5 text-xs text-muted-foreground hover:bg-accent"
                  onClick={() => setDue(`${addDays(isoDay(), n)}T${due.slice(11) || "10:00"}`)}>{l}</button>
              ))}
            </div>
          </div>
          <SelectField name="priority" label="Priority" options={LEVELS} defaultValue={task?.priority ?? "Medium"} />
          <RecordPicker kind="lead" name="lead_id" label="Related lead" initial={leadOpt} error={errors.lead_id} />
          <RecordPicker kind="property" name="property_id" label="Related property" initial={propOpt} error={errors.property_id} />
          <AreaField name="description" label="Description" defaultValue={task?.description ?? ""} className="sm:col-span-2" />
        </div>
      </FormErrors>
      <DialogFooter>
        {task && (
          <ConfirmDelete title={`Delete ${task.code}?`} description="This follow-up will be permanently removed." action={() => deleteTask(task.id)} success="Follow-up deleted" onDone={close}
            trigger={<Button type="button" variant="ghost" className="text-destructive hover:text-destructive sm:mr-auto"><Trash2 />Delete</Button>} />
        )}
        <Button type="button" variant="outline" onClick={close}>Cancel</Button>
        <SubmitButton pending={pending}>{task ? "Save changes" : "Add follow-up"}</SubmitButton>
      </DialogFooter>
    </form>
  );
}
