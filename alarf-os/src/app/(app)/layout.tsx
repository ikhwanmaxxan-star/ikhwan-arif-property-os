import { Shell } from "@/components/shell";
import { today } from "@/lib/calc";
import { getReminderData, getSettings } from "@/lib/data";
import { reminders } from "@/lib/reminders";
import { requireUser } from "@/lib/supabase/server";

export default async function Layout({ children }: { children: React.ReactNode }) {
  await requireUser();
  const [s, d] = await Promise.all([getSettings(), getReminderData()]);
  return <Shell company={s.company} waiting={reminders(d, today()).reduce((n, g) => n + g.items.length, 0)}>{children}</Shell>;
}
