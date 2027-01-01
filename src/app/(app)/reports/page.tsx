import type { Metadata } from "next";
import { BarChart, type Row } from "@/components/reports/bar-chart";
import { RangeFilter } from "@/components/reports/range-filter";
import { PageHeader } from "@/components/shared/display";
import { FilterProvider, FilterResults } from "@/components/shared/filters";
import { formatDate } from "@/lib/format";
import { param, type Params } from "@/lib/queries";
import { requireUser } from "@/lib/supabase/server";
import { shown } from "@/lib/constants";

export const metadata: Metadata = { title: "Reports" };
type Key = "by_state" | "by_area" | "by_category" | "by_transaction" | "by_status" | "by_sale_price" | "by_rental_price" | "leads_by_source" | "leads_by_category" | "leads_by_status";
type Report = Record<Key, Row[]> & Record<"property_total" | "lead_total" | "lead_converted" | "task_due" | "task_completed", number>;
const day = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : undefined);
const rate = (a: number, b: number) => (b ? `${Math.round((a / b) * 1000) / 10}%` : "–");

function Tile({ label, value, detail }: { label: string; value: string; detail: string }) {
  return <div className="rounded-xl border bg-card px-5 py-4"><p className="text-[13px] text-muted-foreground">{label}</p><p className="mt-1 text-2xl font-semibold">{value}</p><p className="mt-0.5 text-xs text-muted-foreground">{detail}</p></div>;
}

export default async function ReportsPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const from = day(param(params, "from"));
  const to = day(param(params, "to"));
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("report_data", { p_from: from, p_to: to });
  if (error) throw new Error(error.message);
  const r = data as unknown as Report;
  return (
    <FilterProvider>
      <PageHeader title="Reports" description={from || to ? `${from ? formatDate(from) : "Start"} to ${to ? formatDate(to) : "today"}` : "All time"} />
      <RangeFilter />
      <FilterResults>
        <div className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Tile label="Listings added" value={r.property_total.toLocaleString()} detail="By date added" />
          <Tile label="Leads added" value={r.lead_total.toLocaleString()} detail="By date created" />
          <Tile label="Lead conversion rate" value={rate(r.lead_converted, r.lead_total)} detail={`${r.lead_converted} of ${r.lead_total} leads converted`} />
          <Tile label="Follow-up completion rate" value={rate(r.task_completed, r.task_due)} detail={`${r.task_completed} of ${r.task_due} due follow-ups done`} />
        </div>
        <h2 className="mb-3 text-base font-semibold">Property reports</h2>
        <div className="mb-8 grid gap-5 lg:grid-cols-2">
          <BarChart title="Listings by state" rows={r.by_state} />
          <BarChart title="Listings by area" rows={r.by_area} note={r.by_area.length === 10 ? "Top 10 areas" : undefined} />
          <BarChart title="Listings by category" rows={r.by_category} />
          <BarChart title="Listing status" rows={r.by_status.map((x) => ({ ...x, label: shown(x.label) }))} />
          <BarChart title="Sale listings by asking price" rows={r.by_sale_price} />
          <BarChart title="Rental listings by monthly rent" rows={r.by_rental_price} />
          <BarChart title="Listings by transaction type" rows={r.by_transaction} />
        </div>
        <h2 className="mb-3 text-base font-semibold">CRM reports</h2>
        <div className="grid gap-5 lg:grid-cols-2">
          <BarChart title="Leads by source" rows={r.leads_by_source} />
          <BarChart title="Leads by status" rows={r.leads_by_status} />
          <BarChart title="Leads by category" rows={r.leads_by_category} />
        </div>
      </FilterResults>
    </FilterProvider>
  );
}
