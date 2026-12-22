import Link from "next/link";
import { TrendingDown } from "lucide-react";
import { StatusBadge } from "@/components/shared/display";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatNumber, formatRM, relativeDay } from "@/lib/format";
import { priceLabel } from "@/lib/share";
import type { MasterHit } from "@/lib/types";
import { MasterFavourite } from "./controls";
import { dropOf, hrefOf, ListingCard, placeOf } from "./listing-card";

type Row = MasterHit & { thumb: string | null };
const sizeOf = (r: Row) => (r.built_up_sqft ? formatNumber(r.built_up_sqft, "sqft") : r.land_sqft ? `${formatNumber(r.land_sqft, "sqft")} land` : "–");
function Price({ r }: { r: Row }) {
  const down = dropOf(r);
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
      {r.bmv != null && r.bmv >= 10 && <StatusBadge value={`BMV ${Math.floor(r.bmv)}%${r.bmv_confidence === "Low" ? ", low confidence" : ""}`} className={r.bmv_confidence === "Low" ? "" : "bg-ok-soft text-ok"} />}
      {r.coa_status !== "Unknown" && <StatusBadge value={r.coa_status} />}
      {r.kind !== "Own" && r.ad_permission === "Allowed" && <StatusBadge value="Ads allowed" className="bg-ok-soft text-ok" />}
      {r.ads && <StatusBadge value={`Ad on ${r.ads.join(", ")}`} className="bg-info-soft text-info" />}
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
            <p className="truncate text-[13px] text-muted-foreground">{placeOf(r)}</p>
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
    <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
      {rows.map((r) => <li key={r.id}><ListingCard r={r} heading="h2"><div className="flex flex-wrap gap-1.5"><Badges r={r} /></div></ListingCard></li>)}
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
              <TableCell className="max-w-72 pl-4"><Link href={hrefOf(r)} className="block truncate font-medium hover:underline">{r.title}</Link><span className="block truncate text-xs text-muted-foreground">{r.code} · {placeOf(r)}</span></TableCell>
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
