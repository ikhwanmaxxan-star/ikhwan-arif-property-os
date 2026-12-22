"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Loader2, Trash2 } from "lucide-react";
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import type { Result } from "@/lib/types";
import { useFormAction } from "./form";

export function ConfirmDelete({ title, description, action, onDone, success = "Deleted", trigger, confirmLabel = "Delete" }: {
  title: string; description: string; action: () => Promise<Result>; onDone?: () => void;
  success?: string; trigger?: React.ReactNode; confirmLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const { pending, run } = useFormAction();
  return (
    <AlertDialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
      <AlertDialogTrigger asChild>
        {trigger ?? <Button variant="outline" className="text-destructive hover:text-destructive"><Trash2 />Delete</Button>}
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
          <Button variant="destructive" disabled={pending} onClick={() => run(action, () => { setOpen(false); toast.success(success); onDone?.(); })}>
            {pending && <Loader2 className="animate-spin" />}{confirmLabel}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
