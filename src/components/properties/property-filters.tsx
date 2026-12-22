"use client";

import { useState } from "react";
import { Heart, LayoutGrid, SlidersHorizontal, Table2, X } from "lucide-react";
import { DebouncedInput, FilterSelect, useFilters } from "@/components/shared/filters";
import { Button } from "@/components/ui/button";
import * as C from "@/lib/constants";
import { cn } from "@/lib/utils";

const MORE = ["state", "area", "type", "min", "max", "listing"];
const ALL = [...MORE, "q", "txn", "category", "status", "fav"];

export function PropertyFilters({ areas }: { areas: string[] }) {
  const { get, set } = useFilters();
  const active = MORE.filter((k) => get(k)).length;
  const [more, setMore] = useState(active > 0);
  const view = get("view") === "table" ? "table" : "grid";
  const fav = get("fav") === "1";
  return (
    <div className="mb-5 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <DebouncedInput k="q" icon placeholder="Search title, location or property ID" aria-label="Search properties" className="min-w-56 flex-1" />
        <Button variant="outline" className={cn("bg-card", fav && "border-brand/50 bg-brand-soft")} aria-pressed={fav} onClick={() => set({ fav: fav ? "" : "1" })}><Heart />Favourites</Button>
        <Button variant="outline" className="bg-card" aria-expanded={more} onClick={() => setMore(!more)}><SlidersHorizontal />More filters{active > 0 && ` (${active})`}</Button>
        <div className="flex rounded-md border bg-card p-0.5" role="group" aria-label="View">
          {([["grid", LayoutGrid, "Grid view"], ["table", Table2, "Table view"]] as const).map(([v, Icon, label]) => (
            <button key={v} type="button" aria-label={label} title={label} aria-pressed={view === v} onClick={() => set({ view: v === "grid" ? "" : v, page: get("page") })}
              className={cn("rounded p-2 text-muted-foreground", view === v && "bg-secondary text-foreground")}><Icon className="size-4" /></button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <FilterSelect k="txn" label="Transaction type" all="Sale and rent" options={[["For Sale", "For sale"], ["For Rent", "For rent"], ["For Sale / Rent", "Listed for both"]]} />
        <FilterSelect k="category" label="Property category" all="All categories" options={C.CATEGORIES} />
        <FilterSelect k="status" label="Property status" all="All statuses" options={C.PROPERTY_STATUSES} />
        <FilterSelect k="sort" label="Sort by" options={[["", "Latest first"], ["oldest", "Oldest first"], ["price_asc", "Lowest price"], ["price_desc", "Highest price"],
          ...(/_(asc|desc)$/.test(get("sort")) && !get("sort").startsWith("price") ? [[get("sort"), "Table column"] as [string, string]] : [])]} />
      </div>
      {more && (
        <div className="grid grid-cols-2 gap-2 rounded-lg border bg-card p-3 lg:grid-cols-6">
          <FilterSelect k="state" label="State" all="All states" options={C.STATES} />
          <FilterSelect k="area" label="Area" all="All areas" options={areas} />
          <FilterSelect k="type" label="Property type" all="All types" options={C.PROPERTY_TYPES} />
          <FilterSelect k="listing" label="Listing status" all="Any listing status" options={C.EFFECTIVE_LISTING_STATUSES} />
          <DebouncedInput k="min" inputMode="numeric" placeholder="Min price RM" aria-label="Minimum price" />
          <DebouncedInput k="max" inputMode="numeric" placeholder="Max price RM" aria-label="Maximum price" />
        </div>
      )}
      {ALL.some((k) => get(k)) && (
        <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => set(Object.fromEntries(ALL.map((k) => [k, ""])))}><X />Clear filters</Button>
      )}
    </div>
  );
}
