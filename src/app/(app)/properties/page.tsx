import type { Metadata } from "next";
import Link from "next/link";
import { Building2, Plus } from "lucide-react";
import { PropertyFilters } from "@/components/properties/property-filters";
import { PropertyGrid, PropertyTable } from "@/components/properties/property-list";
import { EmptyState, PageHeader, Pagination } from "@/components/shared/display";
import { FilterProvider, FilterResults } from "@/components/shared/filters";
import { Button } from "@/components/ui/button";
import { listProperties, PAGE_SIZE, param, type Params } from "@/lib/queries";
import { requireUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Property Listings" };

export default async function PropertiesPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const { supabase } = await requireUser();
  const [{ rows, count, page }, options] = await Promise.all([listProperties(params), supabase.rpc("property_filter_options")]);
  const areas = (options.data as { areas: string[] } | null)?.areas ?? [];
  const filtered = Object.keys(params).some((k) => !["view", "sort", "page"].includes(k) && param(params, k));
  const add = <Button asChild><Link href="/properties/new"><Plus />Add property</Link></Button>;
  return (
    <FilterProvider>
      <PageHeader title="Property Listings" description={`${count.toLocaleString()} ${count === 1 ? "listing" : "listings"}${filtered ? " match your filters" : ""}`}>{add}</PageHeader>
      {(count > 0 || filtered) && <PropertyFilters areas={areas} />}
      <FilterResults>
        {rows.length ? (param(params, "view") === "table" ? <PropertyTable rows={rows} params={params} /> : <PropertyGrid rows={rows} />)
          : filtered || page > 1 ? <EmptyState icon={Building2} title="No listings match" description="Try a wider price range or clear a filter." />
          : <EmptyState icon={Building2} title="No listings yet" description="Add your first property to start building your database.">{add}</EmptyState>}
        <Pagination page={page} count={count} size={PAGE_SIZE} params={params} base="/properties" />
      </FilterResults>
    </FilterProvider>
  );
}
