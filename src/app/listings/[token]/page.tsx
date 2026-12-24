import type { Metadata } from "next";
import { ExternalLink, MessageCircle, SearchX } from "lucide-react";
import { BoardFilters } from "@/components/board/filters";
import { Logo } from "@/components/layout/nav";
import { EmptyState, Pagination, StatusBadge } from "@/components/shared/display";
import { FilterProvider, FilterResults } from "@/components/shared/filters";
import { Button } from "@/components/ui/button";
import { narrow, PRICES, RENTS, STATUS, statusOf, TYPES, type Board, type BoardRow } from "@/lib/board";
import { formatDate, formatDateTime, formatRM, whatsappUrl } from "@/lib/format";
import { pageOf, param, type Params } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Listings", robots: { index: false, follow: false }, referrer: "no-referrer" };
const SIZE = 30;

export default async function BoardPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<Params> }) {
  const { token } = await params, sp = await searchParams;
  const { data, error } = /^[A-Za-z0-9_-]{24,64}$/.test(token) ? await (await createClient()).rpc("board", { p_token: token }) : { data: null, error: null };
  if (error) throw new Error(error.message);
  const board = data as Board | null;
  const header = <header className="bg-sidebar px-5 py-4 text-white"><Logo /></header>;
  if (!board) return <div className="min-h-dvh bg-background">{header}<main className="mx-auto max-w-2xl px-5 py-8"><h1 className="text-xl font-semibold">This link is no longer open</h1><p className="mt-1 text-sm text-muted-foreground">Ask the agent who gave it to you for a new one.</p></main></div>;

  const pick = { q: param(sp, "q"), type: param(sp, "type"), price: param(sp, "price"), area: param(sp, "area"), status: param(sp, "status"), deal: param(sp, "deal") }, rent = pick.deal === "rent";
  const found = narrow(board.rows, pick), pages = Math.max(1, Math.ceil(found.rows.length / SIZE)), page = Math.min(pageOf(sp), pages);
  const areas = [...new Set(board.rows.flatMap((r) => r.area ?? r.city ?? []))].sort((a, b) => a.localeCompare(b));
  const money = (r: BoardRow) => { const v = rent ? r.rental_price : r.asking_price; return v === null ? "Price not stated" : `${formatRM(v)}${rent ? " / month" : ""}`; };
  const facts = (r: BoardRow) => [r.category, r.bedrooms !== null && `${r.bedrooms} bedrooms`, r.bathrooms !== null && `${r.bathrooms} bathrooms`, r.built_up_sqft && `${r.built_up_sqft.toLocaleString("en-MY")} sqft`, r.land_sqft && `Land ${r.land_sqft.toLocaleString("en-MY")} sqft`, r.tenure].filter(Boolean).join(" · ");
  return (
    <div className="min-h-dvh bg-background">
      {header}
      <main className="mx-auto max-w-6xl px-5 py-6">
        <h1 className="text-xl font-semibold">Listings by {board.name}</h1>
        <p className="mt-1 mb-5 text-sm text-muted-foreground">{[board.ren, board.agency, board.updated && `Updated ${formatDateTime(board.updated)}`].filter(Boolean).join(" · ")}</p>
        <FilterProvider>
          <BoardFilters rent={board.rows.some((r) => r.transaction_type !== "For Sale")} areas={areas} prices={rent ? RENTS : PRICES} statuses={STATUS.map(([k, label]) => [k, label, found.statuses[k]])}
            types={[["", "All", found.anyType], ...TYPES.map(([k, label]): [string, string, number] => [k, label, found.types[k]]), ...(found.types.other ? [["other", "Other", found.types.other] as [string, string, number]] : [])]} />
          <FilterResults>
            <p role="status" className="mt-6 mb-3 text-sm font-semibold">{found.rows.length.toLocaleString()} {found.rows.length === 1 ? "listing" : "listings"}</p>
            {found.rows.length ? <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{found.rows.slice((page - 1) * SIZE, page * SIZE).map((r) => (
              <li key={r.code} className="flex flex-col rounded-xl border bg-card p-4">
                <div className="flex flex-wrap items-center gap-2"><p className="mr-auto text-lg font-semibold tabular-nums">{money(r)}</p>{r.offer && <StatusBadge value={r.offer} />}<StatusBadge value={statusOf(r)} /></div>
                <h2 className="mt-1 font-medium break-words">{r.title}</h2>
                <p className="mt-1 text-[13px] text-muted-foreground">{[r.area ?? r.city, r.state].filter(Boolean).join(", ")}</p>
                <p className="mt-1 text-[13px] text-muted-foreground">{facts(r)}</p>
                <p className="mt-2 mb-4 text-[13px] text-muted-foreground">{r.code}{r.posted_on && ` · posted ${formatDate(r.posted_on)}`}</p>
                <div className="mt-auto flex flex-wrap gap-2">
                  {r.source_url && <Button asChild size="sm" variant="outline" className="flex-1"><a href={r.source_url} target="_blank" rel="noopener noreferrer"><ExternalLink />Photos and details</a></Button>}
                  {board.phone && <Button asChild size="sm" className="flex-1"><a href={whatsappUrl(board.phone, `Hi, listing ni masih available?\n${r.title}\n${money(r)}${r.source_url ? `\n${r.source_url}` : ""}`)} target="_blank" rel="noopener noreferrer"><MessageCircle />WhatsApp</a></Button>}
                </div>
              </li>))}</ul> : <EmptyState icon={SearchX} title="No listings match" description="Try another type, a wider price or all areas." />}
            <Pagination page={page} count={found.rows.length} size={SIZE} params={sp} base={`/listings/${token}`} />
          </FilterResults>
        </FilterProvider>
      </main>
    </div>
  );
}
