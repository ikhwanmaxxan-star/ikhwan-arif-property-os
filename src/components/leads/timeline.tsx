import Link from "next/link";
import { ArrowRightLeft, Building2, CalendarClock, CheckCircle2, Eye, Flag, Handshake, Link2, Mail, MessageCircle, MessageSquare, Phone, StickyNote, Unlink, UserPlus } from "lucide-react";
import { formatDateTime } from "@/lib/format";
import type { ActivityRow } from "@/lib/types";
import { DeleteEntry } from "./controls";

const ICONS: Record<string, typeof Phone> = {
  Call: Phone, WhatsApp: MessageCircle, SMS: MessageSquare, Email: Mail, Meeting: Handshake, Viewing: Eye, "Lead Created": UserPlus,
  "Status Changed": ArrowRightLeft, "Priority Changed": Flag, "Note Added": StickyNote, "Property Linked": Link2, "Property Unlinked": Unlink,
  "Follow-Up Scheduled": CalendarClock, "Follow-Up Completed": CheckCircle2,
};
export type TimelineEntry = ActivityRow & { properties?: { code: string; title: string } | null; leads?: { full_name: string } | null };

export function Timeline({ items, showLead, readOnly }: { items: TimelineEntry[]; showLead?: boolean; readOnly?: boolean }) {
  return (
    <ol>
      {items.map((a, i) => {
        const Icon = ICONS[a.activity_type] ?? StickyNote;
        return (
          <li key={a.id} className="relative flex gap-3 pb-5 last:pb-0">
            {i < items.length - 1 && <span aria-hidden className="absolute top-8 bottom-1 left-[13.5px] w-px bg-border" />}
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-secondary text-muted-foreground"><Icon className="size-3.5" /></span>
            <div className="min-w-0 flex-1 pt-0.5">
              <div className="flex flex-wrap items-baseline gap-x-2 text-sm">
                <span className="font-medium">{a.activity_type}</span>
                {!a.is_system && a.direction && <span className="text-xs text-muted-foreground">{a.direction}</span>}
                {showLead && a.leads && <Link href={`/leads/${a.lead_id}`} className="text-brand hover:underline">{a.leads.full_name}</Link>}
                <time dateTime={a.occurred_at} className="ml-auto text-xs text-muted-foreground">{formatDateTime(a.occurred_at)}</time>
              </div>
              <p className="mt-0.5 text-sm break-words whitespace-pre-line text-muted-foreground">{a.summary}</p>
              {!a.is_system && a.property_id && a.properties && (
                <Link href={`/properties/${a.property_id}`} className="mt-1 inline-flex items-center gap-1 text-xs text-brand hover:underline"><Building2 className="size-3" />{a.properties.code} {a.properties.title}</Link>
              )}
            </div>
            {!a.is_system && !readOnly && <DeleteEntry id={a.id} kind="activity" />}
          </li>
        );
      })}
    </ol>
  );
}
