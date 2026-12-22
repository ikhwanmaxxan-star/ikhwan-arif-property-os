import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { StatusBadge } from "@/components/shared/display";
import { formatNumber, relativeDay } from "@/lib/format";
import { priceLabel } from "@/lib/share";
import type { MasterRow } from "@/lib/types";

export const MATCH_COLUMNS = "id, code, property_id, kind, title, project_name, full_address, area, city, state, category, transaction_type, asking_price, rental_price, built_up_sqft, land_sqft, bedrooms, bathrooms, floor_level, tenure, agent_name, agency_name, agent_phone, agent_key, source_channel, source_url, availability, listed_on" as const;
export type MatchRow = Pick<MasterRow, "id" | "code" | "property_id" | "kind" | "title" | "project_name" | "full_address" | "area" | "city" | "state" | "category" | "transaction_type" | "asking_price" | "rental_price" | "built_up_sqft" | "land_sqft"
  | "bedrooms" | "bathrooms" | "floor_level" | "tenure" | "agent_name" | "agency_name" | "agent_phone" | "agent_key" | "source_channel" | "source_url" | "availability" | "listed_on">;

export function MatchCard({ l, reasons, children }: { l: MatchRow; reasons?: string[]; children?: React.ReactNode }) {
  const agent = l.kind === "Own" ? "My listing" : [l.agent_name, l.agency_name].filter(Boolean).join(", ") || "Agent unknown";
  return (
    <div className="min-w-0 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
        <Link href={l.property_id ? `/properties/${l.property_id}` : `/master/${l.id}`} className="min-w-0 font-medium break-words hover:underline">{l.title}</Link>
        <span className="font-semibold tabular-nums">{priceLabel(l)}</span>
      </div>
      <p className="mt-0.5 text-[13px] text-muted-foreground">{[l.code, l.project_name, l.area ?? l.city, l.category, l.built_up_sqft && formatNumber(l.built_up_sqft, "sqft"), l.land_sqft && `${formatNumber(l.land_sqft, "sqft")} land`, l.bedrooms != null && `${l.bedrooms} bed`, l.floor_level && `floor ${l.floor_level}`, l.tenure].filter(Boolean).join(" · ")}</p>
      <p className="mt-0.5 text-[13px] text-muted-foreground">
        {l.agent_key ? <Link href={`/master/agents/${l.agent_key}`} className="text-brand hover:underline">{agent === "Agent unknown" ? l.agent_phone : agent}</Link> : agent}
        {l.source_channel && ` · ${l.source_channel}`} · {relativeDay(l.listed_on)}
        {l.source_url && <> · <a href={l.source_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-brand hover:underline">Original<ExternalLink className="size-3" /></a></>}
      </p>
      <div className="mt-2 flex flex-wrap gap-1.5"><StatusBadge value={l.availability} />{reasons?.map((r) => <StatusBadge key={r} value={r} />)}</div>
      {children && <div className="mt-3">{children}</div>}
    </div>
  );
}
