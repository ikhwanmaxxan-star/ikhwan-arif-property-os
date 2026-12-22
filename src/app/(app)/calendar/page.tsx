import type { Metadata } from "next";
import { CalendarBoard } from "@/components/calendar/calendar-board";
import type { CalendarEvent } from "@/components/calendar/event-dialog";
import { PageHeader } from "@/components/shared/display";
import { splitByDay, visibleDays, type CalendarView } from "@/lib/calendar";
import { addDays, isoDay } from "@/lib/format";
import { param, type Params } from "@/lib/queries";
import { requireUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Calendar" };

export default async function CalendarPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const v = param(params, "view");
  const view: CalendarView = v === "week" || v === "day" ? v : "month";
  const today = isoDay();
  const asked = param(params, "date");
  const date = /^(19|20|21)\d\d-\d\d-\d\d$/.test(asked) && !Number.isNaN(Date.parse(asked)) ? asked : today;
  const days = visibleDays(view, date);
  const from = `${days[0]}T00:00:00+08:00`;
  const to = `${addDays(days[days.length - 1], 1)}T00:00:00+08:00`;
  const { supabase } = await requireUser();
  const [events, tasks, appointments] = await Promise.all([
    supabase.from("calendar_events").select("*, leads(full_name, code), properties(title, code)").lt("starts_at", to).gt("ends_at", from).order("starts_at"),
    supabase.from("follow_up_tasks").select("id, title, due_at, status, lead_id").gte("due_at", from).lt("due_at", to).order("due_at"),
    supabase.from("leads").select("id, full_name, owner_appointment_at").eq("category", "Owner").gte("owner_appointment_at", from).lt("owner_appointment_at", to),
  ]);
  const error = events.error ?? tasks.error ?? appointments.error;
  if (error) throw new Error(error.message);
  const after = (iso: string, min: number) => new Date(Date.parse(iso) + min * 60_000).toISOString();
  const items = [
    ...((events.data ?? []) as CalendarEvent[]).map((e) => ({ key: `e${e.id}`, title: e.title, label: e.event_type, start: new Date(e.starts_at).toISOString(), end: new Date(e.ends_at).toISOString(), event: e })),
    ...(tasks.data ?? []).map((t) => ({ key: `t${t.id}`, title: t.title, label: "Follow-up task", start: after(t.due_at, 0), end: after(t.due_at, 30), done: t.status === "Completed", href: t.lead_id ? `/leads/${t.lead_id}` : `/tasks?view=${t.status === "Completed" ? "completed" : isoDay(t.due_at) < today ? "overdue" : isoDay(t.due_at) === today ? "today" : "upcoming"}` })),
    ...(appointments.data ?? []).map((l) => ({ key: `a${l.id}`, title: `Appointment: ${l.full_name}`, label: "Owner Appointment", start: after(l.owner_appointment_at!, 0), end: after(l.owner_appointment_at!, 60), href: `/leads/${l.id}` })),
  ].flatMap(splitByDay).filter((i) => days.includes(i.day)).sort((a, b) => a.start.localeCompare(b.start));
  return (
    <>
      <PageHeader title="Calendar" />
      <CalendarBoard view={view} date={date} today={today} days={days} items={items} />
    </>
  );
}
