"use client";

import Link from "next/link";
import { Building2, Check, Pencil, User } from "lucide-react";
import { toast } from "sonner";
import { StatusBadge } from "@/components/shared/display";
import { useFormAction } from "@/components/shared/form";
import { setTaskCompleted } from "@/lib/actions/work";
import { formatDateTime, formatTime, relativeDay } from "@/lib/format";
import type { Task } from "@/lib/types";
import { cn } from "@/lib/utils";
import { TaskDialog } from "./task-dialog";

export function TaskItem({ task, hideLead, compact }: { task: Task; hideLead?: boolean; compact?: boolean }) {
  const { pending, run } = useFormAction();
  const done = task.status === "Completed";
  const toggle = () => run(() => setTaskCompleted(task.id, !done), () => { toast.success(done ? "Follow-up reopened" : "Follow-up completed"); });
  return (
    <li className="flex items-start gap-3 py-3">
      <button type="button" role="checkbox" aria-checked={done} aria-label={`Mark "${task.title}" as ${done ? "pending" : "completed"}`} disabled={pending} onClick={toggle}
        className={cn("relative mt-0.5 flex size-5 shrink-0 items-center justify-center rounded border border-input bg-card transition-colors after:absolute after:-inset-2.5 hover:border-brand disabled:opacity-50", done && "border-primary bg-primary text-white")}>
        {done && <Check className="size-3.5" />}
      </button>
      <div className="min-w-0 flex-1">
        <p className={cn("text-sm font-medium break-words", done && "text-muted-foreground line-through")}>{task.title}</p>
        {!compact && task.description && <p className="mt-0.5 text-sm break-words whitespace-pre-line text-muted-foreground">{task.description}</p>}
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span className={cn(task.effective_status === "Overdue" && "font-medium text-destructive")} title={formatDateTime(task.due_at)}>
            {done ? `Completed ${formatDateTime(task.completed_at)}` : `${relativeDay(task.due_at)}, ${formatTime(task.due_at)}`}
          </span>
          {!hideLead && task.lead_id && <Link href={`/leads/${task.lead_id}`} className="inline-flex min-w-0 items-center gap-1 hover:text-foreground hover:underline"><User className="size-3 shrink-0" />{task.lead_name}</Link>}
          {task.property_id && <Link href={`/properties/${task.property_id}`} className="inline-flex max-w-full min-w-0 items-center gap-1 hover:text-foreground hover:underline"><Building2 className="size-3 shrink-0" /><span className="truncate">{task.property_title}</span></Link>}
          {!compact && <span className="font-mono">{task.code}</span>}
        </div>
      </div>
      {task.effective_status === "Overdue" ? <StatusBadge value="Overdue" /> : !done && !compact && <StatusBadge value={task.priority} />}
      {!compact && task.effective_status === "Overdue" && <StatusBadge value={task.priority} className="hidden sm:inline-flex" />}
      {!compact && (
        <TaskDialog task={task} trigger={<button type="button" aria-label={`Edit ${task.code}`} className="-my-1 rounded-md p-2 text-muted-foreground hover:bg-accent"><Pencil className="size-4" /></button>} />
      )}
    </li>
  );
}
