import Link from "next/link";
import { Bath, BedDouble, MapPin, Maximize, MessageCircle, Send, TrendingDown } from "lucide-react";
import { formatNumber, formatRM, isoDay, relativeDay, whatsappUrl } from "@/lib/format";
import { priceLabel } from "@/lib/share";
import type { MasterRow } from "@/lib/types";
import { cn } from "@/lib/utils";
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

const SHAPES = {
  high: <><path d="M58 96V26h26v70M84 96V44h24v52" /><path d="M66 38h10M66 50h10M66 62h10M66 74h10M92 56h8M92 68h8M92 80h8" /></>,
  land: <><path d="M20 78c22-14 40-14 62-4s42 8 60-4" /><path d="M44 74V54m0 0c-10 0-12-14 0-22 12 8 10 22 0 22M112 76V60m0 0c-8 0-9-11 0-17 9 6 8 17 0 17" /></>,
  shop: <><path d="M44 96V46h72v50M40 46l6-14h68l6 14" /><path d="M56 96V66h20v30M86 66h20v16H86z" /></>,
  home: <><path d="M38 96V58l42-28 42 28v38" /><path d="M72 96V74h16v22M50 66h12v12H50zM98 66h12v12H98z" /></>,
};
const shapeOf = (c: string | null) => (/condo|apart|flat|serviced|studio/i.test(c ?? "") ? "high" : /land$/i.test(c ?? "") ? "land" : /shop|office|factory|warehouse|commercial|industrial/i.test(c ?? "") ? "shop" : "home");

/** The listing's own photo, or a drawing of its type. A photo of another property is never shown. */
export function CardPhoto({ src, category, className }: { src: string | null; category: string | null; className?: string }) {
  return (
    <span className={cn("block overflow-hidden bg-brand-soft", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src ? <img src={src} alt="" loading="lazy" className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" /> : (
        <svg viewBox="0 0 160 100" role="img" aria-label="No photo yet" className="size-full text-brand/45" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round"><path d="M12 96h136" />{SHAPES[shapeOf(category)]}</svg>
      )}
    </span>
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
          {down > 0 && <p className="mt-0.5 inline-flex items-center gap-1 text-[13px] font-medium text-brand"><TrendingDown className="size-3.5" />{formatRM(down)} lower</p>}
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
