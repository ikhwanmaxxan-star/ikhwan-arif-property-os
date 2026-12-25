import Link from "next/link";
import { Bath, BedDouble, MapPin, Maximize, MessageCircle, Send, TrendingDown } from "lucide-react";
import { formatNumber, formatRM, isoDay, relativeDay, whatsappUrl } from "@/lib/format";
import { priceLabel } from "@/lib/share";
import type { MasterRow } from "@/lib/types";
import { cn } from "@/lib/utils";
import { StatusBadge } from "@/components/shared/display";
import { MasterFavourite } from "./controls";

export type CardRow = Pick<MasterRow, "id" | "code" | "property_id" | "title" | "project_name" | "area" | "city" | "state" | "built_up_sqft" | "land_sqft" | "bedrooms" | "bathrooms" | "tenure" | "category" | "transaction_type"
  | "asking_price" | "rental_price" | "previous_price" | "agent_phone" | "source_channel" | "source_url" | "listed_on" | "is_favourite" | "lot_position" | "availability"> & { bumi_status?: string | null; thumb: string | null };

export const hrefOf = (r: { id: string; property_id: string | null }) => (r.property_id ? `/properties/${r.property_id}` : `/master/${r.id}`);
export const placeOf = (r: { area: string | null; city: string | null; state: string | null }) => [...new Set([r.area ?? r.city, r.state].filter(Boolean))].join(", ") || "Location unknown";
export const dropOf = (r: Pick<CardRow, "transaction_type" | "asking_price" | "rental_price" | "previous_price">) => {
  const now = r.transaction_type === "For Rent" ? r.rental_price : r.asking_price;
  return r.previous_price && now && r.previous_price > now ? r.previous_price - now : 0;
};
/** Asks the listing agent; opens WhatsApp for the user to read and send. */
export const askAgent = (r: Pick<CardRow, "title" | "area" | "transaction_type" | "asking_price" | "rental_price">) =>
  `Hi, saya berminat dengan listing ${r.title}${priceLabel(r) !== "–" ? `, ${priceLabel(r)}` : ""}. Unit masih available? Saya ada ready buyer. Boleh co-agency?`;

const win = "fill-brand-soft";
const SHAPES = {
  high: <><path d="M50 22h32v78H50z" /><path d="M86 42h26v58H86z" opacity=".65" /><path className={win} d="M57 30h7v8h-7zM68 30h7v8h-7zM57 45h7v8h-7zM68 45h7v8h-7zM57 60h7v8h-7zM68 60h7v8h-7zM57 75h7v8h-7zM68 75h7v8h-7zM93 51h12v6H93zM93 65h12v6H93zM93 79h12v6H93z" /></>,
  land: <><path d="M-90 84c30-6 60 2 90-6s50-14 78-5 52 9 82-3 60-4 90 2v28H-90z" opacity=".55" /><path d="M56 80V62c-13 0-17-20-4-32 5-5 9-5 14 0 13 12 9 32-4 32v18zM102 80V68c-9 0-12-14-3-22 4-4 7-4 11 0 9 8 6 22-3 22v12z" /></>,
  shop: <><path d="M44 50h72v50H44z" /><path d="M40 32h80l6 20H34z" opacity=".65" /><path className={win} d="M52 62h28v22H52zM88 62h20v38H88z" /></>,
  home: <><path d="M80 24 34 60h10v40h72V60h10z" /><path className={win} d="M71 74h18v26H71zM52 66h13v13H52zM95 66h13v13H95z" /></>,
};
const shapeOf = (c: string | null) => (/condo|apart|flat|serviced|studio/i.test(c ?? "") ? "high" : /land$/i.test(c ?? "") ? "land" : /shop|office|factory|warehouse|commercial|industrial/i.test(c ?? "") ? "shop" : "home");

/** The listing's own photo, or a drawing of its type. A photo of another property is never shown. */
export function CardPhoto({ src, category, className, small }: { src: string | null; category: string | null; className?: string; small?: boolean }) {
  return (
    <span className={cn("flex items-end overflow-hidden bg-brand-soft", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src ? <img src={src} alt="" loading="lazy" className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" /> : (
        <svg viewBox="0 0 160 100" role="img" aria-label="No photo yet" preserveAspectRatio={`xMidYMax ${small ? "slice" : "meet"}`} className={cn("w-full overflow-visible text-brand", small ? "h-full" : "h-3/4")} fill="currentColor">{SHAPES[shapeOf(category)]}</svg>
      )}
    </span>
  );
}

/** A short row for Home: picture, price, name and status. */
export function ListingRow({ r }: { r: CardRow }) {
  const down = dropOf(r);
  return (
    <Link href={hrefOf(r)} className="group flex h-full items-center gap-3.5 rounded-2xl border bg-card p-3 shadow-soft transition duration-200 hover:border-brand/40">
      <CardPhoto src={r.thumb} category={r.category} small className="size-19 shrink-0 rounded-xl" />
      <span className="min-w-0 flex-1">
        <span className="block text-lg leading-tight font-bold tabular-nums">{priceLabel(r) === "–" ? "Price unknown" : priceLabel(r)}</span>
        <span className="mt-0.5 block truncate text-sm">{r.title}</span>
        <span className="mt-1.5 flex flex-wrap items-center gap-2"><StatusBadge value={r.availability === "Reserved" ? "Booked" : r.availability} />{down > 0 && <span className="inline-flex items-center gap-1 text-[13px] font-medium text-ok"><TrendingDown className="size-3.5" />{formatRM(down)} lower</span>}</span>
      </span>
    </Link>
  );
}

const action = "relative z-10 inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium text-muted-foreground hover:bg-accent hover:text-foreground";
export function ListingCard({ r, badge, children, footer, heading: H = "h3" }: { r: CardRow; badge?: React.ReactNode; children?: React.ReactNode; footer?: React.ReactNode; heading?: "h2" | "h3" }) {
  const down = dropOf(r), fresh = isoDay() === r.listed_on, stats = [[BedDouble, r.bedrooms, "bed"], [Bath, r.bathrooms, "bath"], [Maximize, r.built_up_sqft ?? r.land_sqft, r.built_up_sqft ? "sqft" : "sqft land"]] as const;
  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-xl border bg-card shadow-soft transition duration-200 focus-within:ring-2 focus-within:ring-ring/50 hover:-translate-y-0.5 hover:border-brand/40">
      <div className="relative">
        <CardPhoto src={r.thumb} category={r.category} className="aspect-[16/9] w-full" />
        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">{badge}{fresh && <span className="rounded-full bg-card px-2.5 py-1 text-xs font-semibold text-brand shadow-sm">New</span>}</div>
        <MasterFavourite id={r.id} propertyId={r.property_id} value={r.is_favourite} className="absolute top-2.5 right-2.5 rounded-full border-0 shadow-sm" />
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <div>
          <p className="text-lg leading-tight font-bold tabular-nums">{priceLabel(r) === "–" ? "Price unknown" : priceLabel(r)}</p>
          {down > 0 && <p className="mt-0.5 inline-flex items-center gap-1 text-[13px] font-medium text-ok"><TrendingDown className="size-3.5" />{formatRM(down)} lower</p>}
        </div>
        <div>
          <H className="line-clamp-2 text-[15px] font-semibold"><Link href={hrefOf(r)} className="outline-none after:absolute after:inset-0">{r.title}</Link></H>
          <p className="mt-0.5 flex items-center gap-1 truncate text-[13px] text-muted-foreground"><MapPin className="size-3.5 shrink-0" />{placeOf(r)}</p>
        </div>
        <p className="flex flex-wrap gap-x-3 gap-y-1 text-[13px]">
          {stats.map(([Icon, v, unit]) => v != null && <span key={unit} className="inline-flex items-center gap-1"><Icon className="size-4 text-muted-foreground" />{formatNumber(v)} {unit}</span>)}
        </p>
        <p className="text-[13px] text-muted-foreground">{[r.category ?? "Type unknown", r.tenure ?? "Tenure unknown", r.lot_position, r.bumi_status].filter(Boolean).join(" · ")}</p>
        {children}
        <p className="mt-auto flex justify-between gap-2 pt-1 text-xs text-muted-foreground"><span className="truncate">{r.source_channel ?? r.code}</span><span className="shrink-0">{relativeDay(r.listed_on)}</span></p>
        {footer !== null && (
          <div className="-mx-1.5 -mb-1.5 flex flex-wrap items-center gap-0.5 border-t pt-2">
            {r.agent_phone && !r.property_id && <a href={whatsappUrl(r.agent_phone, askAgent(r))} target="_blank" rel="noopener noreferrer" className={action}><MessageCircle className="size-4" />Ask agent</a>}
            {r.source_url && /^https?:\/\//i.test(r.source_url) && <a href={r.source_url} target="_blank" rel="noopener noreferrer" className={action}><Send className="size-4" />Original</a>}
            {footer}
          </div>
        )}
      </div>
    </article>
  );
}
