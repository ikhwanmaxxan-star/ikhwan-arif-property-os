import Link from "next/link";
import { ArrowDown, ArrowUp, Bath, BedDouble, ImageIcon, Ruler } from "lucide-react";
import { StatusBadge } from "@/components/shared/display";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate, formatNumber } from "@/lib/format";
import type { Params } from "@/lib/queries";
import { priceLabel } from "@/lib/share";
import type { Property } from "@/lib/types";
import { cn } from "@/lib/utils";
import { FavouriteButton } from "./controls";

type Row = Property & { thumb: string | null };
const place = (p: Property) => [p.area, p.state].join(", ");

export function Thumb({ src, className }: { src: string | null; className?: string }) {
  return (
    <span className={cn("flex items-center justify-center overflow-hidden bg-muted", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src ? <img src={src} alt="" loading="lazy" className="size-full object-cover" /> : <ImageIcon className="size-5 text-muted-foreground/40" />}
    </span>
  );
}

export function PropertyGrid({ rows }: { rows: Row[] }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {rows.map((p) => (
        <li key={p.id} className="relative overflow-hidden rounded-xl border bg-card transition-shadow focus-within:ring-2 focus-within:ring-ring/50 hover:shadow-md">
          <Thumb src={p.thumb} className="aspect-[16/10] w-full" />
          <FavouriteButton id={p.id} value={p.is_favourite} className="absolute top-3 right-3 z-10" />
          <div className="space-y-2.5 p-4">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <StatusBadge value={p.effective_status} />
              {p.effective_listing_status !== "Active" && !["Expired", "Closed"].includes(p.effective_listing_status) && <StatusBadge value={p.effective_listing_status} />}
              <span className="truncate">{p.transaction_type}</span>
              <span className="ml-auto font-mono">{p.code}</span>
            </div>
            <div>
              <h2 className="truncate text-[15px] font-semibold">
                <Link href={`/properties/${p.id}`} className="outline-none after:absolute after:inset-0">{p.title}</Link>
              </h2>
              <p className="truncate text-sm text-muted-foreground">{p.category} · {place(p)}</p>
            </div>
            <p className="text-base font-semibold">{priceLabel(p)}</p>
            <div className="flex flex-wrap gap-x-4 gap-y-1 border-t pt-3 text-[13px] text-muted-foreground">
              <span className="flex items-center gap-1.5"><Ruler className="size-3.5" />{formatNumber(p.built_up_sqft ?? p.land_sqft, "sqft")}{!p.built_up_sqft && p.land_sqft ? " land" : ""}</span>
              <span className="flex items-center gap-1.5" title="Bedrooms"><BedDouble className="size-3.5" />{p.bedrooms ?? "–"}</span>
              <span className="flex items-center gap-1.5" title="Bathrooms"><Bath className="size-3.5" />{p.bathrooms ?? "–"}</span>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function PropertyTable({ rows, params }: { rows: Row[]; params: Params }) {
  const sort = String(params.sort ?? "");
  const current = sort === "" ? "added_desc" : sort === "oldest" ? "added_asc" : sort;
  const head = (key: string, label: string, right?: boolean) => {
    const dir = current === `${key}_asc` ? "asc" : current === `${key}_desc` ? "desc" : null;
    const next = `${key}_${dir === "asc" ? "desc" : "asc"}`;
    const u = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => typeof v === "string" && !["sort", "page"].includes(k) && u.set(k, v));
    if (next === "added_asc") u.set("sort", "oldest");
    else if (next !== "added_desc") u.set("sort", next);
    const Icon = dir === "asc" ? ArrowUp : ArrowDown;
    return (
      <TableHead aria-sort={dir ? (dir === "asc" ? "ascending" : "descending") : "none"} className={right ? "text-right" : undefined}>
        <Link href={`/properties?${u}`} scroll={false} className="inline-flex items-center gap-1 hover:text-foreground">{label}{dir && <Icon className="size-3.5" />}</Link>
      </TableHead>
    );
  };
  return (
    <div className="rounded-xl border bg-card">
      <Table>
        <TableHeader>
          <TableRow className="[&_th]:text-xs [&_th]:text-muted-foreground">
            <TableHead className="pl-4">ID</TableHead>
            {head("title", "Property")}{head("area", "Location")}<TableHead>Type</TableHead>{head("price", "Price", true)}{head("size", "Built-up", true)}
            <TableHead className="text-right">Bed / bath</TableHead>{head("status", "Status")}{head("added", "Added")}<TableHead><span className="sr-only">Favourite</span></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((p) => (
            <TableRow key={p.id}>
              <TableCell className="pl-4 font-mono text-xs text-muted-foreground">{p.code}</TableCell>
              <TableCell className="max-w-60">
                <Link href={`/properties/${p.id}`} className="flex items-center gap-3 font-medium hover:underline">
                  <Thumb src={p.thumb} className="h-9 w-12 shrink-0 rounded" /><span className="truncate">{p.title}</span>
                </Link>
              </TableCell>
              <TableCell><span className="block">{p.area}</span><span className="text-xs text-muted-foreground">{p.state}</span></TableCell>
              <TableCell><span className="block">{p.category}</span><span className="text-xs text-muted-foreground">{p.transaction_type}</span></TableCell>
              <TableCell className="text-right font-medium tabular-nums">{priceLabel(p).split(" · ").map((x) => <span key={x} className="block">{x}</span>)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatNumber(p.built_up_sqft, "sqft")}</TableCell>
              <TableCell className="text-right tabular-nums">{p.bedrooms ?? "–"} / {p.bathrooms ?? "–"}</TableCell>
              <TableCell><StatusBadge value={p.effective_status} /></TableCell>
              <TableCell className="text-muted-foreground">{formatDate(p.date_added)}</TableCell>
              <TableCell className="pr-3 text-right"><FavouriteButton id={p.id} value={p.is_favourite} className="border-0 bg-transparent" /></TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
