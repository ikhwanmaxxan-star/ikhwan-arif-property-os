import type { CalendarEvent } from "@/components/calendar/event-dialog";
import { addDays, isoDay } from "./format";

export type CalendarView = "month" | "week" | "day";
export type CalendarItem = {
  key: string;
  title: string;
  label: string;
  start: string;
  end: string;
  day: string;
  done?: boolean;
  /** Tasks and owner appointments open their own record; events open the editor. */
  href?: string;
  event?: CalendarEvent;
};

const weekday = (day: string) => (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7; // Monday = 0
export const weekStart = (day: string) => addDays(day, -weekday(day));

/** Days on screen, first to last. */
export function visibleDays(view: CalendarView, date: string) {
  if (view === "day") return [date];
  const first = view === "week" ? weekStart(date) : weekStart(`${date.slice(0, 7)}-01`);
  let n = 7;
  if (view === "month") {
    const next = shiftMonth(date, 1);
    n = Math.ceil((Date.parse(next) - Date.parse(first)) / 86_400_000 / 7) * 7;
  }
  return Array.from({ length: n }, (_, i) => addDays(first, i));
}

/** First day of the month `n` months away. */
export function shiftMonth(date: string, n: number) {
  const [y, m] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 10);
}
export const shift = (view: CalendarView, date: string, dir: 1 | -1) =>
  view === "month" ? shiftMonth(date, dir) : addDays(date, dir * (view === "week" ? 7 : 1));

/** One entry per day touched, so multi-day events show on each day. */
export function splitByDay(item: Omit<CalendarItem, "day">): CalendarItem[] {
  const out: CalendarItem[] = [];
  const last = isoDay(new Date(Math.max(Date.parse(item.start), Date.parse(item.end) - 1)));
  for (let d = isoDay(item.start), i = 0; d <= last && i < 62; d = addDays(d, 1), i++) out.push({ ...item, key: `${item.key}:${d}`, day: d });
  return out;
}

export type Placed = CalendarItem & { top: number; height: number; lane: number; lanes: number };

/** Minutes-from-midnight positions, with overlapping items placed side by side. */
export function layoutDay(items: CalendarItem[], minLength = 30): Placed[] {
  const placed: Placed[] = [];
  let group: Placed[] = [];
  let groupEnd = -1;
  const close = () => {
    const lanes = Math.max(0, ...group.map((g) => g.lane)) + 1;
    group.forEach((g) => (g.lanes = lanes));
    group = [];
  };
  const minutes = (iso: string, day: string) => (Date.parse(iso) - Date.parse(`${day}T00:00:00+08:00`)) / 60_000;
  for (const it of [...items].sort((a, b) => a.start.localeCompare(b.start))) {
    const from = Math.min(1440 - minLength, Math.max(0, minutes(it.start, it.day)));
    const to = Math.min(1440, Math.max(from + minLength, minutes(it.end, it.day)));
    if (from >= groupEnd) close();
    let lane = 0;
    while (group.some((g) => g.lane === lane && g.top + g.height > from)) lane++;
    const p = { ...it, top: from, height: to - from, lane, lanes: 1 };
    group.push(p);
    placed.push(p);
    groupEnd = Math.max(group.length === 1 ? -1 : groupEnd, to);
  }
  close();
  return placed;
}
