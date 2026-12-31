"use client";

import { useState } from "react";
import { ChevronDown, LayoutGrid, Rows3, SlidersHorizontal, Table2, X } from "lucide-react";
import { DebouncedInput, FilterSelect, useFilters } from "@/components/shared/filters";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import * as C from "@/lib/constants";
import { cn } from "@/lib/utils";

export type MasterOptions = { areas: string[]; districts: string[]; projects: string[]; sources: string[] };

/** Tick as many as you like; the choice is kept in the address as a|b|c. */
function MultiSelect({ k, label, options }: { k: string; label: string; options: readonly string[] }) {
  const { get, set } = useFilters();
  const [find, setFind] = useState("");
  const chosen = get(k).split("|").filter(Boolean);
  const shown = options.filter((o) => C.shown(o).toLowerCase().includes(find.toLowerCase())).slice(0, 100);
  const text = !chosen.length ? label : chosen.length === 1 ? C.shown(chosen[0]) : `${label} (${chosen.length})`;
  return (
    <DropdownMenu onOpenChange={(o) => !o && setFind("")}>
      <DropdownMenuTrigger asChild>
        <button type="button" aria-label={chosen.length ? `${label}: ${chosen.map(C.shown).join(", ")}` : label}
          className={cn("flex h-9 w-full min-w-0 items-center justify-between gap-2 rounded-md border border-input bg-card px-3 text-left text-sm shadow-xs", chosen.length > 0 && "border-brand/50 bg-brand-soft")}>
          <span className="truncate">{text}</span><ChevronDown className="size-4 shrink-0 opacity-50" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-80 w-60 overflow-y-auto">
        {options.length > 10 && (
          <input value={find} onChange={(e) => setFind(e.target.value)} onKeyDown={(e) => e.key !== "Escape" && e.key !== "Tab" && e.stopPropagation()} placeholder={`Find ${label.toLowerCase()}`} aria-label={`Find ${label.toLowerCase()}`}
            className="mb-1 h-8 w-full rounded border bg-background px-2 text-sm outline-none focus:border-ring" />
        )}
        {shown.map((o) => (
          <DropdownMenuCheckboxItem key={o} checked={chosen.includes(o)} onSelect={(e) => e.preventDefault()}
            onCheckedChange={(on) => set({ [k]: (on ? [...chosen, o] : chosen.filter((c) => c !== o)).join("|") })}>{C.shown(o)}</DropdownMenuCheckboxItem>
        ))}
        {!shown.length && <p className="px-2 py-3 text-sm text-muted-foreground">{options.length ? "No match" : "Nothing recorded yet"}</p>}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const MORE = ["state", "district", "project", "title_type", "bumi_status", "furnishing", "renovation", "lot_position", "tenure", "ad_permission", "source", "beds", "baths", "bu_min", "bu_max", "land_min", "land_max", "owner_direct", "dropped", "bmv"];
const ALL = [...MORE, "area", "category", "min", "max", "coa_status", "availability", "days", "txn"];

export function MasterFilters({ options }: { options: MasterOptions }) {
  const { get, set } = useFilters();
  const active = MORE.filter((k) => get(k)).length;
  const [more, setMore] = useState(active > 0);
  const view = get("view");
  const setView = (v: string) => set({ view: v, page: get("page") });
  const viewCls = "rounded p-2 text-muted-foreground";
  const onCls = "bg-secondary text-foreground";
  return (
    // Stays in reach on a computer; on a phone it would cover the results
    <div className="z-10 -mx-2 mb-4 space-y-2 rounded-xl px-2 py-2 lg:glass-bar lg:sticky lg:top-14">
      {/* On a phone the results come first; the filters open with the button */}
      <div className={cn("grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-8", !more && "max-md:hidden")}>
        <MultiSelect k="area" label="Area" options={options.areas} />
        <MultiSelect k="category" label="Property type" options={C.MASTER_CATEGORIES} />
        <DebouncedInput k="min" inputMode="numeric" placeholder="Min RM" aria-label="Minimum price" />
        <DebouncedInput k="max" inputMode="numeric" placeholder="Max RM" aria-label="Maximum price" />
        <MultiSelect k="coa_status" label="Co-agency" options={C.COA_STATUSES} />
        <MultiSelect k="availability" label="Availability" options={C.AVAILABILITIES} />
        <FilterSelect k="days" label="Date posted" all="Any date" options={[["1", "Today"], ["3", "Last 3 days"], ["7", "Last 7 days"], ["14", "Last 14 days"], ["30", "Last 30 days"], ["90", "Last 90 days"]]} />
        <FilterSelect k="sort" label="Sort by" options={[["", "Best match"], ["newest", "Newest"], ["price_asc", "Lowest price"], ["price_desc", "Highest price"], ["psf_asc", "Lowest RM/sqft"], ["bmv", "Most below market"], ["size_desc", "Largest"], ["size_asc", "Smallest"], ["oldest", "Oldest"]]} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" className="bg-card" aria-expanded={more} onClick={() => setMore(!more)}><SlidersHorizontal /><span className="max-md:hidden">More filters</span><span className="md:hidden">Filters</span>{active > 0 && ` (${active})`}</Button>
        {ALL.some((k) => get(k)) && <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => set(Object.fromEntries(ALL.map((k) => [k, ""])))}><X />Clear filters</Button>}
        <div className="ml-auto flex rounded-md border bg-card p-0.5" role="group" aria-label="View">
          <button type="button" aria-label="Table view" title="Table view" aria-pressed={!view} onClick={() => setView("")} className={cn(viewCls, "max-md:hidden", !view && onCls)}><Table2 className="size-4" /></button>
          <button type="button" aria-label="Card view" title="Card view" aria-pressed={view === "cards"} onClick={() => setView("cards")} className={cn(viewCls, view === "cards" && onCls)}><LayoutGrid className="size-4" /></button>
          <button type="button" aria-label="Compact view" title="Compact view" aria-pressed={view === "compact"} onClick={() => setView("compact")} className={cn(viewCls, view === "compact" && onCls, !view && "max-md:bg-secondary max-md:text-foreground")}><Rows3 className="size-4" /></button>
        </div>
      </div>
      {more && (
        <div className="grid max-h-[55vh] grid-cols-2 gap-2 overflow-y-auto rounded-lg border bg-card p-3 md:grid-cols-4 xl:grid-cols-6">
          <MultiSelect k="state" label="State" options={C.STATES} />
          <MultiSelect k="district" label="District" options={options.districts} />
          <MultiSelect k="project" label="Project" options={options.projects} />
          <MultiSelect k="tenure" label="Tenure" options={C.TENURES} />
          <MultiSelect k="title_type" label="Title" options={C.TITLE_TYPES} />
          <MultiSelect k="bumi_status" label="Bumi status" options={C.BUMI_STATUSES} />
          <MultiSelect k="furnishing" label="Furnishing" options={C.FURNISHINGS} />
          <MultiSelect k="renovation" label="Renovation" options={C.RENOVATIONS} />
          <MultiSelect k="lot_position" label="Lot position" options={C.LOT_POSITIONS} />
          <MultiSelect k="ad_permission" label="Advertising" options={C.AD_PERMISSIONS} />
          <MultiSelect k="source" label="Source channel" options={options.sources} />
          <FilterSelect k="txn" label="Sale or rent" all="Sale and rent" options={[["For Sale", "For sale"], ["For Rent", "For rent"]]} />
          <FilterSelect k="beds" label="Bedrooms" all="Any bedrooms" options={["1", "2", "3", "4", "5"].map((n) => [n, `${n}+ bedrooms`] as [string, string])} />
          <FilterSelect k="baths" label="Bathrooms" all="Any bathrooms" options={["1", "2", "3", "4"].map((n) => [n, `${n}+ bathrooms`] as [string, string])} />
          <DebouncedInput k="bu_min" inputMode="numeric" placeholder="Built-up min sqft" aria-label="Minimum built-up" />
          <DebouncedInput k="bu_max" inputMode="numeric" placeholder="Built-up max sqft" aria-label="Maximum built-up" />
          <DebouncedInput k="land_min" inputMode="numeric" placeholder="Land min sqft" aria-label="Minimum land size" />
          <DebouncedInput k="land_max" inputMode="numeric" placeholder="Land max sqft" aria-label="Maximum land size" />
          <FilterSelect k="owner_direct" label="Owner direct" all="Agent or owner" options={[["1", "Direct owner only"]]} />
          <FilterSelect k="dropped" label="Price reduction" all="Any price change" options={[["1", "Price reduced"]]} />
          <FilterSelect k="bmv" label="Below market" all="Any market gap" options={["10", "15", "20", "25", "30"].map((n) => [n, `${n}%+ below sold prices`] as [string, string])} />
        </div>
      )}
    </div>
  );
}
