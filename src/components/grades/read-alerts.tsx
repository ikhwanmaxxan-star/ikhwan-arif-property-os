"use client";

import { useFormAction } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import { readDealAlerts } from "@/lib/actions/grades";

export function ReadDealAlerts() {
  const { pending, run } = useFormAction();
  return <Button variant="outline" className="bg-card" disabled={pending} onClick={() => run(readDealAlerts)}>Clear Telegram alerts</Button>;
}
