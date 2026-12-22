import type { Metadata } from "next";
import Link from "next/link";
import { Plus, Users } from "lucide-react";
import { LeadBoard } from "@/components/leads/board";
import { LeadFilters } from "@/components/leads/lead-filters";
import { EmptyState, PageHeader, Pagination, StatusBadge } from "@/components/shared/display";
import { FilterProvider, FilterResults } from "@/components/shared/filters";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate, formatRM, isoDay, relativeDay } from "@/lib/format";
import { listLeads, PAGE_SIZE, param, type Params } from "@/lib/queries";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "WTB Leads" };

export default async function LeadsPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const board = param(params, "view") === "board";
  const { rows, count, page } = await listLeads(params, board ? 200 : undefined);
  const filtered = Object.keys(params).some((k) => !["sort", "page", "view"].includes(k) && param(params, k));
  const add = <Button asChild><Link href="/leads/new"><Plus />Add lead</Link></Button>;
  const today = isoDay();
  return (
    <FilterProvider>
      <PageHeader title="WTB Leads" description={`${count.toLocaleString()} ${count === 1 ? "lead" : "leads"}${filtered ? " match your filters" : ""}`}>
        <div className="inline-flex rounded-lg bg-secondary p-0.5 text-sm">{[["", "List"], ["board", "Board"]].map(([v, label]) => {
          const u = new URLSearchParams(Object.entries(params).flatMap(([k, x]) => (typeof x === "string" && !["view", "page"].includes(k) ? [[k, x]] : []))); if (v) u.set("view", v);
          return <Link key={label} href={`/leads?${u}`} aria-current={(v === "board") === board ? "page" : undefined} className={cn("rounded-md px-3 py-1.5 text-muted-foreground", (v === "board") === board && "bg-card font-medium text-foreground shadow-sm")}>{label}</Link>;
        })}</div>
        {add}</PageHeader>
      {(count > 0 || filtered) && <LeadFilters />}
      <FilterResults>
        {!rows.length ? (filtered || page > 1 ? <EmptyState icon={Users} title="No leads match" description="Clear a filter or search by name, phone or lead ID." />
          : <EmptyState icon={Users} title="No leads yet" description="Add an owner, buyer or tenant to start tracking follow-ups.">{add}</EmptyState>) : board ? (
          <><LeadBoard key={rows.map((l) => l.id + l.status).join()} leads={rows.map((l) => ({ id: l.id, name: l.full_name, status: l.status, heat: l.classification, wants: [l.category, l.preferred_location, l.budget_max && `max ${formatRM(l.budget_max)}`].filter(Boolean).join(" · ") }))} />{count > rows.length && <p className="mt-3 text-sm text-muted-foreground">The board shows the first {rows.length} leads. Use the filters to see others.</p>}</>
        ) : (
          <>
            <ul className="space-y-2 md:hidden">
              {rows.map((l) => (
                <li key={l.id}><Link href={`/leads/${l.id}`} className="block rounded-xl border bg-card p-4">
                  <span className="flex items-center gap-2"><span className="min-w-0 flex-1 truncate font-medium">{l.full_name}</span><StatusBadge value={l.classification} /></span>
                  <span className="mt-1 block text-sm text-muted-foreground">{l.category} · {l.phone}</span>
                  <span className="mt-2.5 flex items-center gap-2 text-xs text-muted-foreground"><StatusBadge value={l.status} />{l.next_follow_up_at && <span className={cn(isoDay(l.next_follow_up_at) < today && "text-destructive")}>Follow up {relativeDay(l.next_follow_up_at)}</span>}</span>
                </Link></li>
              ))}
            </ul>
            <div className="hidden rounded-xl border bg-card md:block">
              <Table>
                <TableHeader><TableRow className="[&_th]:text-xs [&_th]:text-muted-foreground">
                  <TableHead className="pl-4">ID</TableHead><TableHead>Name</TableHead><TableHead>Category</TableHead><TableHead>Priority</TableHead><TableHead>Status</TableHead><TableHead>Source</TableHead><TableHead>Next follow-up</TableHead><TableHead>Added</TableHead>
                </TableRow></TableHeader>
                <TableBody>{rows.map((l) => (
                  <TableRow key={l.id}>
                    <TableCell className="pl-4 font-mono text-xs text-muted-foreground">{l.code}</TableCell>
                    <TableCell className="max-w-56"><Link href={`/leads/${l.id}`} className="block truncate font-medium hover:underline">{l.full_name}</Link><span className="text-xs text-muted-foreground">{l.phone}</span></TableCell>
                    <TableCell>{l.category}</TableCell><TableCell><StatusBadge value={l.classification} /></TableCell><TableCell><StatusBadge value={l.status} /></TableCell><TableCell>{l.source}</TableCell>
                    <TableCell className={cn("text-muted-foreground", l.next_follow_up_at && isoDay(l.next_follow_up_at) < today && "font-medium text-destructive")}>{l.next_follow_up_at ? relativeDay(l.next_follow_up_at) : "–"}</TableCell>
                    <TableCell className="text-muted-foreground">{formatDate(l.created_at)}</TableCell>
                  </TableRow>
                ))}</TableBody>
              </Table>
            </div>
          </>
        )}
        {!board && <Pagination page={page} count={count} size={PAGE_SIZE} params={params} base="/leads" />}
      </FilterResults>
    </FilterProvider>
  );
}
