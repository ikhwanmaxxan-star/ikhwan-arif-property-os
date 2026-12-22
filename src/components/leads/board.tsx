"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { StatusBadge } from "@/components/shared/display";
import { useFormAction } from "@/components/shared/form";
import { NativeSelect } from "@/components/ui/native-select";
import { updateLeadField } from "@/lib/actions/leads";
import { LEAD_STATUSES } from "@/lib/constants";
import { cn } from "@/lib/utils";

type Card = { id: string; name: string; status: string; heat: string; wants: string };
/** Drag a card to another stage, or use its menu on a phone or keyboard. */
export function LeadBoard({ leads }: { leads: Card[] }) {
  const [cards, setCards] = useState(leads);
  const [over, setOver] = useState("");
  const { run } = useFormAction();
  const move = (id: string, status: string) => {
    const old = cards.find((c) => c.id === id);
    if (!old || old.status === status) return;
    const put = (s: string) => setCards((all) => all.map((c) => (c.id === id ? { ...c, status: s } : c)));
    put(status);
    run(async () => { const r = await updateLeadField(id, "status", status).catch(() => ({ ok: false as const, error: "The change was not saved. Check your connection." })); if (!r.ok) put(old.status); return r; }, () => { toast.success(`${old.name}: ${status}`); });
  };
  return (
    <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-4 sm:mx-0 sm:px-0">
      {LEAD_STATUSES.map((s) => {
        const list = cards.filter((c) => c.status === s);
        return (
          <section key={s} aria-label={s} onDragOver={(e) => { e.preventDefault(); setOver(s); }} onDragLeave={() => setOver("")} onDrop={(e) => { e.preventDefault(); setOver(""); move(e.dataTransfer.getData("text/plain"), s); }}
            className={cn("w-64 shrink-0 rounded-xl bg-muted/70 p-2.5 transition-colors", over === s && "bg-brand-soft ring-2 ring-brand/40")}>
            <h2 className="px-1.5 pt-1 pb-2.5 text-sm font-semibold">{s} <span className="font-normal text-muted-foreground">{list.length}</span></h2>
            <ul className="min-h-16 space-y-2">{list.map((c) => (
              <li key={c.id} draggable onDragStart={(e) => e.dataTransfer.setData("text/plain", c.id)} className="cursor-grab rounded-lg border bg-card p-3 shadow-xs active:cursor-grabbing">
                <div className="flex items-start gap-2"><Link href={`/leads/${c.id}`} className="min-w-0 flex-1 text-sm font-semibold hover:underline">{c.name}</Link><StatusBadge value={c.heat} /></div>
                <p className="mt-1 text-[13px] text-muted-foreground">{c.wants}</p>
                <NativeSelect aria-label={`Stage of ${c.name}`} className="mt-2 h-8 bg-card text-[13px]" value={c.status} onChange={(e) => move(c.id, e.target.value)}>{LEAD_STATUSES.map((x) => <option key={x}>{x}</option>)}</NativeSelect>
              </li>
            ))}</ul>
          </section>
        );
      })}
    </div>
  );
}
