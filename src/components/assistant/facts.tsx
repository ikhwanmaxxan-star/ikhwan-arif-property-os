import { DetailList, StatusBadge } from "@/components/shared/display";
import { scoreReason } from "@/lib/assistant/inbox";
import type { Facts } from "@/lib/assistant/rules";
import { formatRM } from "@/lib/format";

const WHO: Record<Facts["ownership"], string> = { owner: "Yes", family: "Family of the owner", agent: "No, an agent", buyer: "No, a buyer", tenant: "No, a tenant", unknown: "Not known yet" };

export function FactsList({ facts: f, score }: { facts: Facts; score: string | null }) {
  return (
    <div className="space-y-4">
      <div><StatusBadge value={score ?? "Not scored"} /><p className="mt-1.5 text-[13px] text-muted-foreground">{scoreReason(f)}</p></div>
      <DetailList blank="Not known yet" items={[
        ["Owner", WHO[f.ownership]], ["Location", f.location], ["Property type", f.property_type], ["Expected price", f.expected_price == null ? null : formatRM(f.expected_price)],
        ["Timeline", f.timeline], ["Reason for selling", f.motivation], ["Consultation", f.wants_consultation == null ? null : f.wants_consultation ? "Wants one" : "Declined"], ["Preferred time", f.preferred_time],
      ]} />
    </div>
  );
}

export function Bubble({ side, children, note }: { side: "client" | "us"; children: React.ReactNode; note?: React.ReactNode }) {
  return (
    <li className={side === "client" ? "mr-10" : "ml-10 text-right"}>
      <span className={`inline-block max-w-full rounded-xl px-3.5 py-2 text-left text-sm break-words whitespace-pre-line ${side === "client" ? "bg-secondary" : "bg-info-soft"}`}>{children}</span>
      {note && <span className="mt-1 block text-xs text-muted-foreground">{note}</span>}
    </li>
  );
}
