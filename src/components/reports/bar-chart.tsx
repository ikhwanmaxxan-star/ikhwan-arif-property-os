import { EmptyState, Panel } from "@/components/shared/display";
import { BarChart3 } from "lucide-react";

export type Row = { label: string; value: number; converted?: number };

/**
 * One measure per chart, so one colour. Every bar carries its count as text;
 * the share of the total (and conversions) is on hover, focus and in the
 * accessible label.
 */
export function BarChart({ title, note, rows }: { title: string; note?: string; rows: Row[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  const total = rows.reduce((s, r) => s + r.value, 0);
  return (
    <Panel title={title} className="break-inside-avoid">
      {!rows.length ? <EmptyState compact icon={BarChart3} title="No records in this period" /> : (
        <ul className="space-y-1">
          {rows.map((r) => {
            const pct = Math.round((r.value / total) * 100);
            const detail = `${pct}% of total${r.converted !== undefined ? `, ${r.converted} converted` : ""}`;
            return (
              <li key={r.label} tabIndex={0} aria-label={`${r.label}: ${r.value}, ${detail}`} className="group relative grid grid-cols-[minmax(6.5rem,9.5rem)_1fr] items-center gap-3 rounded py-1 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-ring/50">
                <span className="truncate text-muted-foreground" title={r.label}>{r.label}</span>
                <span className="flex items-center gap-2">
                  <span className="h-4 min-w-0.5 rounded-r-[4px] bg-brand transition-[filter] group-hover:brightness-110 print:[print-color-adjust:exact]" style={{ width: `calc((100% - 3rem) * ${r.value / max})` }} />
                  <span className="font-medium tabular-nums">{r.value}</span>
                </span>
                <span role="tooltip" className="pointer-events-none absolute -top-6 right-0 z-10 hidden rounded-md bg-primary px-2 py-1 text-xs whitespace-nowrap text-white shadow group-hover:block group-focus-visible:block">
                  <strong>{r.value}</strong> · {detail}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {note && <p className="mt-3 text-xs text-muted-foreground">{note}</p>}
    </Panel>
  );
}
