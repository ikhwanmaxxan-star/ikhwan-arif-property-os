import "server-only";
import { cache } from "react";
import { requireUser } from "./supabase/server";

export type BuyerAlert = { lead_id: string; name: string; count: number; top: string };
/** Active buyers with listings that meet every must and arrived since their matches were last opened. */
export const getBuyerAlerts = cache(async (): Promise<BuyerAlert[]> => {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("buyer_alerts");
  if (error) console.error("[getBuyerAlerts]", error.message);
  return (data ?? []) as unknown as BuyerAlert[];
});
