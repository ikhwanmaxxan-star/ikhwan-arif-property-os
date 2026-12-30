import Link from "next/link";
import { GradeBadge } from "@/components/grades/grade-badge";
import { radarDeals } from "@/lib/deals";
import { formatRM } from "@/lib/format";
import { pct, type Rules } from "@/lib/grading";

/** Every Grade A that Telegram Search found inside the radar's limits. Nothing has to be added by hand. */
export async function GradeA({ rules, state, group, min, max }: { rules: Rules; state?: string; group?: string; min?: number; max?: number }) {
  const r = { ...rules, radarMin: min ?? rules.radarMin, radarMax: max ?? rules.radarMax }, deals = await radarDeals(r, state, group);
  return (
    <section className="mb-8" aria-label="Grade A from Telegram">
      <h2 className="font-semibold">Grade A from Telegram Search</h2>
      <p className="mt-0.5 mb-3 text-sm text-muted-foreground">At least {r.radarMin}% below transaction value, up to {formatRM(r.radarMax)}, in {state ?? "Kuala Lumpur, Selangor and Negeri Sembilan"}. Added by itself after each search.</p>
      {deals.length ? <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{deals.map(({ hit: h, a, track }) => (
        <li key={h.key}><Link href={`/telegram?deal=${track!.id}`} className="block h-full rounded-xl border bg-card p-4 hover:bg-accent" data-grade-a>
          <span className="flex items-start justify-between gap-2"><span className="text-lg font-semibold tabular-nums">{formatRM(h.price)}</span><GradeBadge a={a} /></span>
          <span className="mt-0.5 block font-medium break-words">{h.title}</span><span className="mt-1 block text-[13px] text-muted-foreground">{[h.area, ...h.facts].filter(Boolean).join(" · ")}</span>
          <span className="mt-2 block text-sm"><b className="text-ok">{pct(a!.sale!.discount)} below</b> transaction value of {formatRM(Math.round(a!.sale!.value))}</span>
        </Link></li>
      ))}</ul> : <p className="rounded-xl border bg-card p-5 text-sm text-muted-foreground">None yet. Search a place in <Link href="/telegram" className="font-medium text-brand hover:underline">Telegram Search</Link> and every Grade A it finds appears here.</p>}
    </section>
  );
}
