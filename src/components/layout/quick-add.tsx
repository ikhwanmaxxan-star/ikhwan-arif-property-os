"use client";

import { useState } from "react";
import Link from "next/link";
import { Building2, CalendarDays, CheckSquare, ListPlus, Plus, Upload, UserPlus } from "lucide-react";
import { EventDialog } from "@/components/calendar/event-dialog";
import { TaskDialog } from "@/components/tasks/task-dialog";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

/** "New" menu available on every screen. */
export function QuickAdd() {
  const [dialog, setDialog] = useState<"task" | "event" | null>(null);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild><Button size="sm" className="bg-gold text-gold-foreground hover:bg-gold/90"><Plus />New</Button></DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuItem asChild><Link href="/properties/new"><Building2 />My property</Link></DropdownMenuItem>
          <DropdownMenuItem asChild><Link href="/master/new"><ListPlus />Master List entry</Link></DropdownMenuItem>
          <DropdownMenuItem asChild><Link href="/master/import"><Upload />Import listings</Link></DropdownMenuItem>
          <DropdownMenuItem asChild><Link href="/leads/new"><UserPlus />Lead</Link></DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setDialog("task")}><CheckSquare />Follow-up</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setDialog("event")}><CalendarDays />Calendar event</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <TaskDialog open={dialog === "task"} onOpenChange={(o) => setDialog(o ? "task" : null)} />
      <EventDialog open={dialog === "event"} onOpenChange={(o) => setDialog(o ? "event" : null)} />
    </>
  );
}
