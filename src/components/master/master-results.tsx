import Link from "next/link";
import { TrendingDown } from "lucide-react";
import { Thumb } from "@/components/properties/property-list";
import { StatusBadge } from "@/components/shared/display";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatNumber, formatRM, relativeDay } from "@/lib/format";
import { priceLabel } from "@/lib/share";
import type { MasterHit } from "@/lib/types";
import { MasterFavourite } from "./controls";

type Row = MasterHit & { thumb: string | null };
const hrefOf = (r: Row) => (r.property_id ? `/properties/${r.property_id}` : `/master/${r.id}`);
const place = (r: Row) => [...new Set([r.area ?? r.city, r.state].filter(Boolean))].join(", ") || "Location unknown";
const sizeOf = (r: Row) => (r.built_up_sqft ? formatNumber(r.built_up_sqft, "sqft") : r.land_sqft ? `${formatNumber(r.land_sqft, "sqft")} land` : "–");
const drop = (r: Row) => {
  const now = r.transaction_type === "For Rent" ? r.rental_price : r.asking_price;
  return r.previous_price && now && r.previous_price > now ? r.previous_price - now : 0;
};

function Price({ r }: { r: Row }) {
  const down = drop(r);
  return (
    <>
      {priceLabel(r).split(" · ").map((x) => <span key={x} className="block font-semibold tabular-nums">{x}</span>)}
      {down > 0 && <span className="inline-flex items-center gap-1 text-xs font-medium text-brand"><TrendingDown className="size-3" />{formatRM(down)} lower</span>}
    </>
  );
}
function Badges({ r }: { r: Row }) {
  return (
    <>
      {r.kind === "Own" && <StatusBadge value="My listing" className="bg-primary text-primary-foreground" />}
      <StatusBadge value={r.availability} />
      {r.coa_status !== "Unknown" && <StatusBadge value={r.coa_status} />}
      {r.kind !== "Own" && r.ad_permission === "Allowed" && <StatusBadge value="Ads allowed" className="bg-[#e8f5ee] text-[#17633b]" />}
      {r.ads && <StatusBadge value={`Ad on ${r.ads.join(", ")}`} className="bg-[#e9f0fc] text-[#1f4fa8]" />}
      {r.same_count > 0 && <StatusBadge value={`${r.same_count + 1} listings, same property`} />}
      {r.owner_direct && <StatusBadge value="Direct owner" />}
    </>
  );
}
const facts = (r: Row) => [r.category ?? "Type unknown", sizeOf(r) !== "–" && sizeOf(r), r.bedrooms != null && `${r.bedrooms} bed`, r.bathrooms != null && `${r.bathrooms} bath`, r.tenure, r.lot_position].filter(Boolean).join(" · ");

export function MasterCompact({ rows, className }: { rows: Row[]; className?: string }) {
  return (
    <ul className={`divide-y overflow-hidden rounded-xl border bg-card ${className ?? ""}`}>
      {rows.map((r) => (
        <li key={r.id} className="relative flex items-start gap-3 px-4 py-3 hover:bg-accent/60">
          <div className="min-w-0 flex-1">
            <Link href={hrefOf(r)} className="block truncate text-sm font-semibold after:absolute after:inset-0">{r.title}</Link>
            <p className="truncate text-[13px] text-muted-foreground">{place(r)}</p>
            <p className="mt-0.5 line-clamp-2 text-[13px] text-muted-foreground">{facts(r)}</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5"><Badges r={r} /></div>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1 text-right text-sm">
            <div><Price r={r} /></div>
            <span className="text-xs text-muted-foreground">{relativeDay(r.listed_on)}</span>
            <MasterFavourite id={r.id} propertyId={r.property_id} value={r.is_favourite} className="-mr-2 border-0 bg-transparent" />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function MasterCards({ rows }: { rows: Row[] }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {rows.map((r) => (
        <li key={r.id} className="relative flex flex-col overflow-hidden rounded-xl border bg-card transition-shadow focus-within:ring-2 focus-within:ring-ring/50 hover:shadow-md">
          {r.thumb && <Thumb src={r.thumb} className="aspect-[16/9] w-full" />}
          <div className="flex flex-1 flex-col gap-2.5 p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="line-clamp-2 text-[15px] font-semibold"><Link href={hrefOf(r)} className="outline-none after:absolute after:inset-0">{r.title}</Link></h2>
                <p className="truncate text-sm text-muted-foreground">{place(r)}</p>
              </div>
              <MasterFavourite id={r.id} propertyId={r.property_id} value={r.is_favourite} className="-mt-1 -mr-1 border-0 bg-transparent" />
            </div>
            <div className="text-base"><Price r={r} /></div>
            <p className="text-[13px] text-muted-foreground">{facts(r)}</p>
            <div className="flex flex-wrap gap-1.5"><Badges r={r} /></div>
            <p className="mt-auto flex justify-between gap-2 border-t pt-2.5 text-xs text-muted-foreground"><span className="truncate">{r.source_channel ?? r.agent_name ?? r.code}</span><span className="shrink-0">{relativeDay(r.listed_on)}</span></p>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function MasterTable({ rows, className }: { rows: Row[]; className?: string }) {
  return (
    <div className={`rounded-xl border bg-card ${className ?? ""}`}>
      <Table>
        <TableHeader>
          <TableRow className="[&_th]:text-xs [&_th]:text-muted-foreground">
            <TableHead className="pl-4">Property</TableHead><TableHead>Type</TableHead><TableHead className="text-right">Price</TableHead><TableHead className="text-right">Size</TableHead>
            <TableHead className="text-right">Bed / bath</TableHead><TableHead>Status</TableHead><TableHead>Posted</TableHead><TableHead><span className="sr-only">Favourite</span></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.id}>
              <TableCell className="max-w-72 pl-4"><Link href={hrefOf(r)} className="block truncate font-medium hover:underline">{r.title}</Link><span className="block truncate text-xs text-muted-foreground">{r.code} · {place(r)}</span></TableCell>
              <TableCell><span className="block">{r.category ?? "Unknown"}</span><span className="text-xs text-muted-foreground">{[r.transaction_type, r.tenure].filter(Boolean).join(", ")}</span></TableCell>
              <TableCell className="text-right"><Price r={r} /></TableCell>
              <TableCell className="text-right tabular-nums"><span className="block">{sizeOf(r)}</span>{r.price_per_sqft != null && <span className="text-xs text-muted-foreground">{formatRM(Math.round(r.price_per_sqft))}/sqft</span>}</TableCell>
              <TableCell className="text-right tabular-nums">{r.bedrooms ?? "–"} / {r.bathrooms ?? "–"}</TableCell>
              <TableCell><div className="flex max-w-56 flex-wrap gap-1"><Badges r={r} /></div></TableCell>
              <TableCell className="text-muted-foreground">{relativeDay(r.listed_on)}</TableCell>
              <TableCell className="pr-3 text-right"><MasterFavourite id={r.id} propertyId={r.property_id} value={r.is_favourite} className="border-0 bg-transparent" /></TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
