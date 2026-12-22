"use client";

import { toast } from "sonner";
import { useFormAction } from "@/components/shared/form";
import { setAlerts } from "@/lib/actions/matching";

export function AlertSwitch({ leadId, on }: { leadId: string; on: boolean }) {
  const { pending, run } = useFormAction();
  return (
    <label className="flex cursor-pointer items-center gap-2.5 border-t py-3 text-sm">
      <input type="checkbox" className="size-4 accent-(--brand)" checked={on} disabled={pending} onChange={() => run(() => setAlerts(leadId, !on), () => { toast.success(on ? "Alerts off for this buyer" : "Alerts on for this buyer"); })} />
      Tell me when a new listing meets every mandatory requirement
    </label>
  );
}
