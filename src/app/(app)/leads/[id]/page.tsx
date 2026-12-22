import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Bot, CalendarDays, CheckSquare, MessageCircle, Pencil, Plus, Sparkles, StickyNote } from "lucide-react";
import { EventDialog } from "@/components/calendar/event-dialog";
import { ContactDialog, DeleteEntry, DeleteLead, LeadSelect, NoteForm } from "@/components/leads/controls";
import { Timeline, type TimelineEntry } from "@/components/leads/timeline";
import { DetailList, EmptyState, PageHeader, Panel, StatusBadge } from "@/components/shared/display";
import { MatchPanel } from "@/components/matching/match-panel";
import { LinkPanel } from "@/components/shared/link-panel";
import { TaskDialog } from "@/components/tasks/task-dialog";
import { TaskItem } from "@/components/tasks/task-item";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatDate, formatDateTime, formatRM, isoDay } from "@/lib/format";
import { asTasks } from "@/lib/queries";
import { getProfile, requireUser } from "@/lib/supabase/server";
import type { Lead } from "@/lib/types";
import { uuid } from "@/lib/validation";

export const metadata: Metadata = { title: "Lead" };

function requirements(l: Lead): [string, React.ReactNode][] {
  if (l.category === "Buyer") return [
    ["Preferred location", l.preferred_location], ["Property type", l.preferred_property_type], ["Budget", l.budget_min == null && l.budget_max == null ? null : `${formatRM(l.budget_min)} to ${formatRM(l.budget_max)}`],
    ["Bedrooms", l.preferred_bedrooms], ["Bathrooms", l.preferred_bathrooms], ["Timeline", l.purchase_timeline],
    ["Financing status", l.financing_status], ["Loan eligibility", formatRM(l.loan_eligibility)],
  ];
  if (l.category === "Owner") return [
    ["Property address", l.owner_property_address], ["Property type", l.owner_property_type], ["Asking price", formatRM(l.owner_asking_price)],
    ["Expected price", formatRM(l.owner_expected_price)], ["Outstanding loan", formatRM(l.owner_outstanding_loan)], ["Reason for selling", l.owner_reason],
    ["Urgency", l.owner_urgency], ["Appointment", formatDateTime(l.owner_appointment_at)], ["Valuation notes", l.owner_valuation_notes],
  ];
  return [
    ["Preferred location", l.preferred_location], ["Budget per month", formatRM(l.budget_max)], ["Property type", l.preferred_property_type],
    ["Move-in date", formatDate(l.move_in_date)], ["Rental duration", l.rental_duration_months ? `${l.rental_duration_months} months` : null], ["Furnishing", l.furnishing_preference],
  ];
}

export default async function LeadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!uuid.safeParse(id).success) notFound();
  const { supabase } = await requireUser();
  const activitySelect = "*, properties(code, title)" as const;
  const [lead, activities, contacts, notes, tasks, links, events, profile, chat] = await Promise.all([
    supabase.from("leads_view").select("*").eq("id", id).maybeSingle(),
    supabase.from("lead_activities").select(activitySelect).eq("lead_id", id).order("occurred_at", { ascending: false }).order("created_at", { ascending: false }).limit(200),
    supabase.from("lead_activities").select(activitySelect).eq("lead_id", id).eq("is_system", false).order("occurred_at", { ascending: false }).limit(200),
    supabase.from("lead_notes").select("*").eq("lead_id", id).order("created_at", { ascending: false }).limit(200),
    supabase.from("follow_up_tasks_view").select("*").eq("lead_id", id).order("status", { ascending: false }).order("due_at").limit(200),
    supabase.from("property_lead_relationships").select("id, relationship_type, properties(id, code, title, area, property_status, expiry_date)").eq("lead_id", id).order("created_at", { ascending: false }),
    supabase.from("calendar_events").select("id, title, event_type, starts_at").eq("lead_id", id).gte("starts_at", new Date().toISOString()).order("starts_at").limit(5),
    getProfile(),
    supabase.from("assistant_chats").select("id").eq("lead_id", id).limit(1).maybeSingle(),
  ]);
  if (lead.error) throw new Error(lead.error.message);
  if (!lead.data) notFound();
  const l = lead.data as unknown as Lead;
  const self = { id: l.id, label: l.full_name, hint: l.code };
  const agent = [profile.full_name, profile.agency_name && `from ${profile.agency_name}`].filter(Boolean).join(" ");
  const taskList = asTasks(tasks.data);
  const addTask = <TaskDialog lead={self} trigger={<Button size="sm" variant="outline"><Plus />Add follow-up</Button>} />;
  return (
    <>
      <PageHeader title={l.full_name} description={<span className="flex flex-wrap items-center gap-2"><span className="font-mono text-xs">{l.code}</span><span>{l.category}</span><StatusBadge value={l.classification} /><StatusBadge value={l.status} /></span>}>
        {l.category !== "Owner" && <Button className="bg-brand hover:bg-brand/90" asChild><Link href={`/matching?lead=${l.id}`}><Sparkles />Find matches</Link></Button>}
        {chat.data && <Button variant="outline" asChild><Link href={`/assistant/${chat.data.id}`}><Bot />WhatsApp chat</Link></Button>}
        <ContactDialog lead={l} mode="whatsapp" agent={agent} />
        <ContactDialog lead={l} mode="log" />
        <Button variant="outline" asChild><Link href={`/leads/${l.id}/edit`}><Pencil />Edit</Link></Button>
        <DeleteLead id={l.id} name={l.full_name} />
      </PageHeader>
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="min-w-0 space-y-5 lg:order-2">
          <Panel>
            <div className="grid grid-cols-2 gap-3 [&_[data-slot=native-select-wrapper]]:w-full">
              <div><p className="mb-1.5 text-xs text-muted-foreground">Status</p><LeadSelect id={l.id} field="status" value={l.status} /></div>
              <div><p className="mb-1.5 text-xs text-muted-foreground">Classification</p><LeadSelect id={l.id} field="classification" value={l.classification} /></div>
            </div>
            <DetailList className="mt-5 border-t pt-4" items={[
              ["Next follow-up", l.next_follow_up_at ? <span key="n" className={isoDay(l.next_follow_up_at) < isoDay() ? "font-medium text-destructive" : "font-medium"}>{formatDateTime(l.next_follow_up_at)}</span> : "None set"],
              ["Last contact", l.last_contact_at ? formatDateTime(l.last_contact_at) : "Not contacted yet"],
              ...(l.converted_at ? [["Converted", formatDateTime(l.converted_at)] as [string, React.ReactNode]] : []),
            ]} />
          </Panel>
          <Panel title="Contact information"><DetailList items={[
            ["Phone", <a key="p" className="text-brand hover:underline" href={`tel:${l.phone}`}>{l.phone}</a>], ["WhatsApp", l.whatsapp || "Same as phone"],
            ["Email", l.email && <a className="text-brand hover:underline" href={`mailto:${l.email}`}>{l.email}</a>], ["Prefers", l.preferred_contact], ["Source", l.source], ["Added", formatDate(l.created_at)],
          ]} /></Panel>
          <Panel title="Upcoming appointments" bodyClass="px-5 py-1" action={<EventDialog lead={self} type={l.category === "Owner" ? "Owner Appointment" : "Buyer Viewing"} trigger={<Button size="sm" variant="ghost"><Plus />Schedule</Button>} />}>
            {!events.data?.length ? <EmptyState compact icon={CalendarDays} title="No appointments" /> : (
              <ul className="divide-y">{events.data.map((e) => <li key={e.id} className="py-3 text-sm"><Link className="hover:underline" href={`/calendar?view=day&date=${isoDay(e.starts_at)}`}><span className="block font-medium">{e.title}</span><span className="text-xs text-muted-foreground">{e.event_type}, {formatDateTime(e.starts_at)}</span></Link></li>)}</ul>
            )}
          </Panel>
        </div>
        <div className="min-w-0 space-y-5 lg:col-span-2">
          <Panel title={l.category === "Owner" ? "Owner information" : "Requirements"}>
            <DetailList className="sm:grid-cols-3" items={requirements(l)} />
            {l.remarks && <div className="mt-4 border-t pt-4"><p className="text-xs text-muted-foreground">Remarks</p><p className="mt-1 text-sm break-words whitespace-pre-line">{l.remarks}</p></div>}
          </Panel>
          {l.category !== "Owner" && <MatchPanel leadId={l.id} />}
          <LinkPanel find="property" ownerId={l.id} defaultType={l.category === "Owner" ? "Owner" : "Interested"} items={(links.data ?? []).flatMap((r) => r.properties ? [{ linkId: r.id, relationship: r.relationship_type, id: r.properties.id, title: r.properties.title, hint: `${r.properties.code} · ${r.properties.area}`, status: ["Available", "Pending"].includes(r.properties.property_status) && r.properties.expiry_date && r.properties.expiry_date < isoDay() ? "Expired" : r.properties.property_status }] : [])} />
          <Tabs defaultValue="timeline" className="rounded-xl border bg-card p-5">
            <TabsList className="mb-3 h-auto max-w-full justify-start overflow-x-auto">
              <TabsTrigger value="timeline">Timeline</TabsTrigger><TabsTrigger value="contact">Communication</TabsTrigger><TabsTrigger value="notes">Notes</TabsTrigger><TabsTrigger value="tasks">Follow-ups</TabsTrigger>
            </TabsList>
            <TabsContent value="timeline"><Timeline items={(activities.data ?? []) as TimelineEntry[]} readOnly /></TabsContent>
            <TabsContent value="contact">{contacts.data?.length ? <Timeline items={contacts.data as TimelineEntry[]} /> : <EmptyState compact icon={MessageCircle} title="No contact recorded yet" description="Use WhatsApp or Log contact to start the history." />}</TabsContent>
            <TabsContent value="notes" className="space-y-5">
              <NoteForm leadId={l.id} />
              {notes.data?.length ? <ul className="divide-y border-t">{notes.data.map((n) => <li key={n.id} className="flex gap-3 py-3"><div className="min-w-0 flex-1"><p className="text-sm break-words whitespace-pre-line">{n.body}</p><p className="mt-1 text-xs text-muted-foreground">{formatDateTime(n.created_at)}</p></div><DeleteEntry id={n.id} kind="note" /></li>)}</ul> : <EmptyState compact icon={StickyNote} title="No notes yet" />}
            </TabsContent>
            <TabsContent value="tasks"><div className="flex justify-end">{addTask}</div>
              {taskList.length ? <ul className="divide-y">{taskList.map((t) => <TaskItem key={t.id} task={t} hideLead />)}</ul> : <EmptyState compact icon={CheckSquare} title="No follow-ups yet" />}
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </>
  );
}
