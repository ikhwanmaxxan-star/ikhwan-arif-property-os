"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { layoutDay, shift, type CalendarItem, type CalendarView } from "@/lib/calendar";
import { formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { EventDialog, type CalendarEvent } from "./event-dialog";

const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const HOUR = 48; // px
const url = (view: string, date: string) => `/calendar?view=${view}&date=${date}`;
const fmtDay = (d: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...o }).format(new Date(`${d}T00:00:00Z`));

export function CalendarBoard({ view, date, today, days, items }: { view: CalendarView; date: string; today: string; days: string[]; items: CalendarItem[] }) {
  const router = useRouter();
  const [creating, setCreating] = useState<string | null>(null);
  const [editing, setEditing] = useState<CalendarEvent | null>(null);
  const open = (it: CalendarItem) => (it.event ? setEditing(it.event) : it.href && router.push(it.href));
  const title = view === "month" ? fmtDay(date, { month: "long", year: "numeric" })
    : view === "day" ? fmtDay(date, { weekday: "long", day: "numeric", month: "long", year: "numeric" })
    : `${fmtDay(days[0], { day: "numeric", month: "short" })} to ${fmtDay(days[6], { day: "numeric", month: "short", year: "numeric" })}`;
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Button variant="outline" size="icon" className="bg-card" asChild><Link href={url(view, shift(view, date, -1))} aria-label={`Previous ${view}`}><ChevronLeft /></Link></Button>
        <Button variant="outline" size="icon" className="bg-card" asChild><Link href={url(view, shift(view, date, 1))} aria-label={`Next ${view}`}><ChevronRight /></Link></Button>
        <Button variant="outline" className="bg-card" asChild><Link href={url(view, today)}>Today</Link></Button>
        <h2 className="mx-1 text-base font-semibold" aria-live="polite">{title}</h2>
        <div className="flex rounded-md border bg-card p-0.5 sm:ml-auto" role="group" aria-label="Calendar view">
          {(["month", "week", "day"] as const).map((v) => (
            <Link key={v} href={url(v, date)} aria-current={view === v ? "true" : undefined} className={cn("rounded px-3 py-1.5 text-sm text-muted-foreground capitalize", view === v && "bg-secondary font-medium text-foreground")}>{v}</Link>
          ))}
        </div>
        <Button onClick={() => setCreating(`${days.includes(today) ? (view === "day" ? date : today) : date}T10:00`)}><Plus />Add event</Button>
      </div>
      {view === "month"
        ? <Month {...{ days, date, today, items }} onOpen={open} onCreate={setCreating} />
        : <TimeGrid {...{ days, today, items }} onOpen={open} onCreate={setCreating} />}
      <p className="mt-3 text-xs text-muted-foreground">Follow-up tasks and owner appointment dates appear here automatically. All times are Malaysian time.</p>
      <EventDialog key={creating ?? "none"} open={!!creating} start={creating ?? undefined} onOpenChange={(o) => !o && setCreating(null)} />
      <EventDialog open={!!editing} event={editing ?? undefined} onOpenChange={(o) => !o && setEditing(null)} />
    </>
  );
}

// Appointments are filled; follow-ups are outlined, so the two never rely on colour alone.
const style = (it: CalendarItem) => cn("text-left text-xs", it.event || it.label === "Owner Appointment" ? "border-l-2 border-l-brand bg-brand-soft text-foreground" : "border bg-card text-foreground", it.done && "text-muted-foreground line-through");

function Month({ days, date, today, items, onOpen, onCreate }: { days: string[]; date: string; today: string; items: CalendarItem[]; onOpen: (i: CalendarItem) => void; onCreate: (s: string) => void }) {
  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <div className="grid grid-cols-7 border-b text-center text-xs font-medium text-muted-foreground">{DOW.map((d) => <div key={d} className="py-2">{d}</div>)}</div>
      <div className="grid grid-cols-7">
        {days.map((d, i) => {
          const list = items.filter((x) => x.day === d);
          const outside = d.slice(0, 7) !== date.slice(0, 7);
          return (
            <div key={d} className={cn("group relative min-h-16 min-w-0 border-b p-1 md:min-h-28 md:p-1.5", i % 7 !== 6 && "border-r", i >= days.length - 7 && "border-b-0", outside && "bg-background/60")}>
              <div className="flex items-center justify-between">
                <Link href={url("day", d)} aria-label={`${fmtDay(d, { day: "numeric", month: "long" })}, ${list.length} items`} className={cn("flex size-6 items-center justify-center rounded-full text-xs hover:bg-accent max-md:after:absolute max-md:after:inset-0", outside && "text-muted-foreground/70", d === today && "bg-primary font-semibold text-white hover:bg-primary")}>{Number(d.slice(8))}</Link>
                <button type="button" aria-label={`Add event on ${fmtDay(d, { day: "numeric", month: "long" })}`} onClick={() => onCreate(`${d}T10:00`)} className="hidden rounded p-0.5 text-muted-foreground opacity-0 group-hover:opacity-100 hover:bg-accent focus-visible:opacity-100 md:block"><Plus className="size-4" /></button>
              </div>
              <div className="mt-1 hidden space-y-1 md:block">
                {list.slice(0, 3).map((it) => (
                  <button key={it.key} type="button" onClick={() => onOpen(it)} title={`${formatTime(it.start)} ${it.title} (${it.label})`} className={cn("block w-full truncate rounded px-1.5 py-0.5", style(it))}>
                    <span className="opacity-70">{formatTime(it.start).replace(":00", "")}</span> {it.title}
                  </button>
                ))}
                {list.length > 3 && <Link href={url("day", d)} className="block px-1.5 text-xs text-muted-foreground hover:underline">{list.length - 3} more</Link>}
              </div>
              {list.length > 0 && <div aria-hidden className="mt-1 flex justify-center gap-0.5 md:hidden">{list.slice(0, 4).map((it) => <span key={it.key} className={cn("size-1.5 rounded-full", it.event || it.label === "Owner Appointment" ? "bg-brand" : "border border-foreground/50")} />)}</div>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function TimeGrid({ days, today, items, onOpen, onCreate }: { days: string[]; today: string; items: CalendarItem[]; onOpen: (i: CalendarItem) => void; onCreate: (s: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const cols = { gridTemplateColumns: `3.25rem repeat(${days.length}, minmax(${days.length > 1 ? "7rem" : "0"}, 1fr))` };
  useEffect(() => {
    const first = Math.min(8 * 60, ...items.map((i) => layoutDay([i])[0].top));
    if (box.current) box.current.scrollTop = Math.max(0, (first / 60) * HOUR - 8);
    // Only when the visible range changes, not after each edit
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days[0], days.length]);
  return (
    <div ref={box} className="h-[70dvh] overflow-auto rounded-xl border bg-card">
      <div className="min-w-fit">
        <div className="sticky top-0 z-10 grid border-b bg-popover" style={cols}>
          <span className="sticky left-0 bg-popover" />
          {days.map((d) => (
            <Link key={d} href={url("day", d)} className="border-l py-2 text-center text-xs text-muted-foreground hover:bg-accent">
              {fmtDay(d, { weekday: "short" })} <span className={cn("ml-0.5 inline-flex size-6 items-center justify-center rounded-full text-sm font-medium text-foreground", d === today && "bg-primary text-white")}>{Number(d.slice(8))}</span>
            </Link>
          ))}
        </div>
        <div className="grid" style={cols}>
          <div className="sticky left-0 z-[5] bg-popover">{Array.from({ length: 24 }, (_, h) => <div key={h} style={{ height: HOUR }} className="relative"><span className="absolute -top-2 right-2 text-[11px] text-muted-foreground">{h ? `${h % 12 || 12} ${h < 12 ? "am" : "pm"}` : ""}</span></div>)}</div>
          {days.map((d) => (
            <div key={d} className="relative border-l">
              {Array.from({ length: 24 }, (_, h) => (
                <button key={h} type="button" tabIndex={-1} aria-label={`Add event ${d} ${h}:00`} onClick={() => onCreate(`${d}T${String(h).padStart(2, "0")}:00`)} style={{ height: HOUR }} className="block w-full border-b border-border/60 hover:bg-accent/60" />
              ))}
              {layoutDay(items.filter((x) => x.day === d)).map((it) => (
                <button key={it.key} type="button" onClick={() => onOpen(it)} title={`${it.title} (${it.label})`} className={cn("absolute overflow-hidden rounded-md px-2 py-1 shadow-xs", style(it))}
                  style={{ top: (it.top / 60) * HOUR + 1, height: (it.height / 60) * HOUR - 2, left: `calc(${(it.lane / it.lanes) * 100}% + 2px)`, width: `calc(${100 / it.lanes}% - 4px)` }}>
                  <span className={cn("block truncate font-medium", it.height < 45 && "inline")}>{it.title}</span>
                  {it.height >= 45 && <span className="block truncate opacity-75">{formatTime(it.start)} · {it.label}</span>}
                </button>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
