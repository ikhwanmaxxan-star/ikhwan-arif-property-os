"use client";

import { X } from "lucide-react";
import { DebouncedInput, FilterSelect, useFilters } from "@/components/shared/filters";
import { Button } from "@/components/ui/button";
import * as C from "@/lib/constants";

const KEYS = ["q", "category", "status", "source", "classification", "stage"];

export function LeadFilters() {
  const { get, set } = useFilters();
  return (
    <div className="mb-5 space-y-3">
      <div className="flex flex-wrap gap-2">
        <DebouncedInput k="q" icon placeholder="Search name, phone, email or lead ID" aria-label="Search leads" className="min-w-56 flex-1" />
        <FilterSelect k="sort" label="Sort by" options={[["", "Newest first"], ["oldest", "Oldest first"], ["name", "Name"], ["follow-up", "Next follow-up"]]} />
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        <FilterSelect k="category" label="Category" all="All categories" options={C.LEAD_CATEGORIES} />
        <FilterSelect k="status" label="Status" all="All statuses" options={C.LEAD_STATUSES} />
        <FilterSelect k="source" label="Source" all="All sources" options={C.LEAD_SOURCES} />
        <FilterSelect k="classification" label="Priority" all="All priorities" options={C.CLASSIFICATIONS} />
        <FilterSelect k="stage" label="Stage" all="Open and closed" options={[["open", "Open leads only"], ["follow-up", "Needs follow-up"]]} />
      </div>
      {KEYS.some((k) => get(k)) && <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => set(Object.fromEntries(KEYS.map((k) => [k, ""])))}><X />Clear filters</Button>}
    </div>
  );
}
