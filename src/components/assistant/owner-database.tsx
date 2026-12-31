"use client";

import "./owner-glass.css";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ArrowUpRight, BadgeCheck, CalendarClock, Check, ChevronDown, Clock3, Download, LockKeyhole, MapPin, MessageCircle, RefreshCw, Search, SlidersHorizontal, Users, Wallet, X } from "lucide-react";
import { toast } from "sonner";
import { StagePicker } from "@/components/assistant/stages";
import { salePlans, sellerRoles, adVariants } from "@/lib/assistant/seller-intent";
import { Button } from "@/components/ui/button";
import { ownerFollowUp } from "@/lib/actions/owner-follow-up";
import { emptyFilters, matches, qualified, websiteCost, type OwnerLead } from "@/lib/assistant/owner-leads";
import { OWNER_STAGES } from "@/lib/constants";
import { addDays, formatDateTime, toLocalInput, whatsappUrl } from "@/lib/format";

const field = "block h-10 w-full min-w-0 rounded-xl border border-input bg-card px-3 text-sm text-foreground focus:outline-2 focus:outline-ring";
const label = "grid min-w-0 gap-1 text-xs font-semibold text-muted-foreground";
const money = (v: number | null) => v === null ? "—" : "RM " + v.toFixed(2);
const size = 20;

function AdCost({ rows, today }: { rows: OwnerLead[]; today: string }) {
  const [from, start] = useState(addDays(today, -6)), [to, end] = useState(today);
  const [spend, setSpend] = useState("");
  const valid = !!from && !!to && from <= to;
  const cost = websiteCost(rows, from, to, spend);
  return (
    <details className="og-cost group mb-4 p-4 text-white">
      <summary className="flex cursor-pointer list-none items-center gap-3">
        <span className="og-wallet"><Wallet size={19} /></span>
        <span className="flex flex-1 flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
          <span className="font-bold">Website lead costs</span>
          <span className="text-xs text-blue-100">{valid ? `${cost.count} website leads · ${cost.good} qualified` : "Check the date range"}</span>
        </span>
        <ChevronDown className="size-5 transition-transform group-open:rotate-180" />
      </summary>
      <div className="mt-3 grid grid-cols-2 items-end gap-3 sm:grid-cols-6 xl:grid-cols-5">
        <label className={label + " !text-blue-100 sm:col-span-2 xl:col-span-1"}>From
          <input type="date" className={field} value={from} max={to || today} onChange={e => { start(e.target.value); setSpend(""); }} />
        </label>
        <label className={label + " !text-blue-100 sm:col-span-2 xl:col-span-1"}>Through
          <input type="date" className={field} value={to} min={from} max={today} onChange={e => { end(e.target.value); setSpend(""); }} />
        </label>
        <label className={label + " !text-blue-100 col-span-2 xl:col-span-1"}>Actual spend (RM)
          <input className={field} type="number" min="0" step="0.01" inputMode="decimal" placeholder="From Ads Manager" value={spend} onChange={e => setSpend(e.target.value)} />
        </label>
        {([["Cost per lead", cost.perLead], ["Cost per qualified", cost.perGenuine]] as const).map(([title, value]) =>
          <div key={title} className="sm:col-span-3 xl:col-span-1 xl:pl-3"><div className="text-xs text-blue-100">{title}</div>
            <div className="mt-1 text-xl font-bold tabular-nums text-gold">{money(value)}</div></div>)}
      </div>
      <p className="mt-3 text-xs leading-relaxed text-blue-100">Enter actual Meta spend for these dates. This estimate uses all new website records in the period, independent of list filters. Qualified includes Genuine, Pending Inspection, Available and Closed / Booked. Spend is not saved.</p>
    </details>
  );
}

function Reminder({ row, today }: { row: OwnerLead; today: string }) {
  const [editing, edit] = useState(false), [pending, transition] = useTransition();
  const save = (date: string | null) => transition(async () => {
    try {
      const result = await ownerFollowUp(row.id, date);
      if (!result.ok) return void toast.error(result.error);
      edit(false);
      toast.success(date ? "Follow-up saved in Tasks" : "Follow-up completed");
    } catch { toast.error("Could not confirm the change. Refresh to check Tasks."); }
  });
  if (editing) return (
    <form className="grid gap-2" onSubmit={e => {
      e.preventDefault();
      const when = new FormData(e.currentTarget).get("due");
      if (typeof when === "string" && when) save(when);
    }}>
      <label className={label}>Follow-up (MYT)
        <input className={field} type="datetime-local" name="due" required defaultValue={row.due ? toLocalInput(row.due) : addDays(today, 1) + "T10:00"} />
      </label>
      <div className="flex gap-2">
        <Button size="sm" disabled={pending}>Save</Button>
        <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={() => edit(false)}>Cancel</Button>
      </div>
    </form>
  );
  return (
    <div className="flex flex-wrap items-center gap-1">
      {!row.optedOut && <button type="button" onClick={() => edit(true)} disabled={pending}
        className={"inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold hover:underline " + (row.due && row.dueDay < today ? "text-destructive" : "text-brand")}>
        <CalendarClock className="size-4" />{row.due ? formatDateTime(row.due) : "Set follow-up"}
      </button>}
      {row.optedOut && <span className="text-sm text-destructive">Opted out</span>}
      {row.due && <Button variant="outline" size="sm" disabled={pending} onClick={() => save(null)}><Check />Done</Button>}
    </div>
  );
}

export function OwnerDatabase({ rows, today }: { rows: OwnerLead[]; today: string }) {
  const router = useRouter();
  const [filters, setFilters] = useState(emptyFilters), [page, setPage] = useState(0);
  const [advanced, showAdvanced] = useState(false);
  const [busy, setBusy] = useState(false);
  const change = (k: keyof typeof filters, value: string) => { setFilters({ ...filters, [k]: value }); setPage(0); };
  const filtered = rows.filter(r => matches(r, filters, today));
  if (filters.due && filters.due !== "none") filtered.sort((a, b) => Date.parse(a.due!) - Date.parse(b.due!));
  const pages = Math.ceil(filtered.length / size), index = Math.max(0, Math.min(page, pages - 1));
  const active = Object.values(filters).some(Boolean);
  const exportRows = async () => {
    setBusy(true);
    try {
      const { ownerWorkbook } = await import("@/lib/assistant/owner-excel");
      const file = new Blob([new Uint8Array(ownerWorkbook(filtered))], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(file);
      a.download = "Owner-Leads-" + today + ".xlsx";
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    } catch { toast.error("Could not export these records. Please try again."); }
    finally { setBusy(false); }
  };
  const late = rows.filter(r => r.due && r.dueDay < today).length;
  const due = rows.filter(r => r.dueDay === today).length;
  const reset = () => { setFilters(emptyFilters); setPage(0); showAdvanced(false); };
  return (
    <div className="owner-glass min-w-0 pb-10">
      <header className="og-hero">
        <p className="flex items-center gap-1.5 text-xs font-semibold"><LockKeyhole size={13} />Private database · MYT</p>
        <h1>Owner Leads</h1>
        <div className="mt-4 flex gap-2">
          <Button className="og-export" onClick={exportRows} disabled={!filtered.length || busy}><Download />{busy ? "Exporting…" : `Export Excel (${filtered.length})`}</Button>
          <Button className="og-refresh" variant="outline" aria-label="Refresh leads" onClick={() => router.refresh()}><RefreshCw /></Button>
        </div>
      </header>
      <div className="og-metrics grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-4">
        {([["All owners", rows.length, "", Users], ["Qualified", rows.filter(qualified).length, "qualified", BadgeCheck],
          ["Due today", due, "today", CalendarClock], ["Overdue", late, "late", Clock3]] as const).map(([title, count, key, Icon]) =>
          <button key={title} type="button" onClick={() => { setFilters({ ...emptyFilters, ...(key === "qualified" ? {stage: key} : {due: key}) }); setPage(0); showAdvanced(false); }}
            aria-pressed={key === "" ? !active : key === "qualified" ? filters.stage === key : filters.due === key}
            className="og-stat" data-kind={key}>
            <span className="og-icon"><Icon strokeWidth={1.9} /></span>
            <span className="og-label">{title}</span>
            <b className="og-value">{count}</b>
          </button>)}
      </div>
      <AdCost rows={rows} today={today} />
      <section className="og-directory" aria-label="Lead directory">
        <div className="grid grid-cols-2 gap-3 border-b p-4 md:grid-cols-4">
          <label className={label + " col-span-2"}>Search owners
            <span className="relative"><Search className="absolute top-3 left-3 size-4" />
              <input type="search" className={field + " !pl-9"} placeholder="Name or phone" value={filters.search} onChange={e => change("search", e.target.value)} /></span>
          </label>
          <label className={label + " col-span-2"}>Area / notes
            <span className="relative"><MapPin className="absolute top-3 left-3 size-4" />
              <input type="search" className={field + " !pl-9"} placeholder="e.g. Cheras" value={filters.area} onChange={e => change("area", e.target.value)} /></span>
          </label>
          <div className="col-span-full flex flex-wrap items-center justify-between gap-2">
            <Button variant="outline" size="sm" aria-expanded={advanced} onClick={() => showAdvanced(!advanced)}>
              <SlidersHorizontal />{advanced ? "Hide filters" : "More filters"}
            </Button>
            <div className="flex flex-wrap items-center gap-2">
              <span role="status" className="text-sm text-muted-foreground">{filters.from && filters.to && filters.from > filters.to ? "Check the date range" : `${filtered.length} of ${rows.length} owners`}</span>
              {active && <Button variant="ghost" size="sm" onClick={reset}><X />Clear filters</Button>}
            </div>
          </div>
          {!advanced && (filters.stage || filters.due || filters.source || filters.priority || filters.role || filters.creative || filters.from || filters.to) &&
            <p className="col-span-full text-sm font-semibold text-brand">{[filters.stage, filters.due, filters.source, filters.priority, filters.role, filters.creative, filters.from && "From " + filters.from, filters.to && "Through " + filters.to].filter(Boolean).join(" · ")}</p>}
          {advanced && <>
          <label className={label}>Stage<select className={field} value={filters.stage} onChange={e => change("stage", e.target.value)}>
            <option value="">All stages</option><option value="qualified">All qualified</option>{OWNER_STAGES.map(s => <option key={s}>{s}</option>)}</select></label>
          <label className={label}>Source<select className={field} value={filters.source} onChange={e => change("source", e.target.value)}>
            <option value="">All sources</option><option>Website</option><option>WhatsApp</option><option>Manual</option></select></label>
          <label className={label}>Sale priority<select className={field} value={filters.priority} onChange={e => change("priority", e.target.value)}>
            <option value="">All priorities</option>{salePlans.map(p => <option key={p.priority} value={p.priority}>{p.priority} · {p.label}</option>)}</select></label>
          <label className={label}>Declared role<select className={field} value={filters.role} onChange={e => change("role", e.target.value)}>
            <option value="">All roles</option>{sellerRoles.map(r => <option key={r}>{r}</option>)}</select></label>
          <label className={label}>Ad link<select className={field} value={filters.creative} onChange={e => change("creative", e.target.value)}>
            <option value="">All links</option>{adVariants.map(c => <option key={c}>{c}</option>)}</select></label>
          <label className={label}>Received from<input className={field} type="date" value={filters.from} max={filters.to || today} onChange={e => change("from", e.target.value)} /></label>
          <label className={label}>Received through<input className={field} type="date" value={filters.to} min={filters.from} max={today} onChange={e => change("to", e.target.value)} /></label>
          <label className={label + " col-span-2"}>Follow-up<select className={field} value={filters.due} onChange={e => change("due", e.target.value)}>
            <option value="">Any date</option><option value="late">Overdue</option><option value="today">Due today</option>
            <option value="future">Upcoming</option><option value="none">Not scheduled</option></select></label>
          </>}
        </div>
        {!filtered.length && <div className="p-10 text-center text-sm text-muted-foreground"><Users className="mx-auto mb-3" />
          {rows.length ? "No matching owners. Clear filters to see all records." : "New owner submissions will appear here."}</div>}
        <ul className="divide-y">
          {filtered.slice(index * size, (index + 1) * size).map(row => (
            <li key={row.id} className="og-row grid items-center gap-3 p-4 sm:grid-cols-2 xl:grid-cols-[1fr_1fr_12rem_16rem]">
              <div className="og-contact">
                <span aria-hidden="true" className="og-avatar">{row.name.trim().split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join("").toUpperCase()}</span>
                <div className="min-w-0">
                <Link href={`/assistant/${row.id}`} className="font-bold wrap-anywhere hover:text-brand">{row.name} <ArrowUpRight className="inline size-4 text-brand" /></Link>
                {row.phone && !row.optedOut ? <a className="mt-1 flex items-center gap-1.5 text-sm text-ok hover:underline" href={whatsappUrl(row.phone)} rel="noreferrer" target="_blank"><MessageCircle className="size-4" />{row.phone}</a> :
                  <div className="mt-1 text-sm text-muted-foreground">{row.phone || "No phone"}</div>}
                </div>
              </div>
              <div className="og-area"><p className="line-clamp-2 text-sm font-semibold wrap-anywhere">{row.area || "Area not recorded"}</p>
                {row.priority && <div className="mt-1 flex flex-wrap items-center gap-1 text-xs">
                  <b className={"rounded-md px-2 py-1 " + (row.priority === "Hot" ? "bg-bad-soft text-bad" : row.priority === "Warm" ? "bg-warn-soft text-warn" : "bg-info-soft text-info")}>{row.priority}</b>
                  <span>{row.timeline} · {row.role}{row.creative && " · " + row.creative}</span>
                </div>}
                <p className="mt-1 text-xs text-muted-foreground">{row.source} · {formatDateTime(row.created)}</p></div>
              <div className="og-stage" data-stage={row.stage}><StagePicker id={row.id} name={row.name} stage={row.stage} className="w-46" /></div>
              <Reminder row={row} today={today} />
            </li>
          ))}
        </ul>
        {pages > 1 && <footer className="flex items-center justify-between border-t p-4 text-sm">
          <Button variant="outline" size="sm" disabled={!index} onClick={() => setPage(index - 1)}>Previous</Button>
          {index + 1} / {pages}<Button variant="outline" size="sm" disabled={index >= pages - 1} onClick={() => setPage(index + 1)}>Next</Button>
        </footer>}
      </section>
    </div>
  );
}
