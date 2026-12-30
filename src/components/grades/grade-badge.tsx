import { Loader2 } from "lucide-react";
import { type Analysis, type Letter } from "@/lib/grading";
import { cn } from "@/lib/utils";

export const GRADE_NAME: Record<Letter, string> = { A: "Excellent deal", B: "Good deal", C: "Normal price", U: "Insufficient data" };
const TONE: Record<Letter, string> = { A: "bg-ok-soft text-ok", B: "bg-warn-soft text-warn", C: "bg-bad-soft text-bad", U: "bg-secondary text-muted-foreground" };
export const DOT: Record<Letter, string> = { A: "bg-ok", B: "bg-gold", C: "bg-bad", U: "bg-muted-foreground/50" };

/** A person's own grade is always marked, so it is never mistaken for one from the figures. */
export function GradeBadge({ a, own, busy }: { a: Analysis | null | undefined; own?: Letter | null; busy?: boolean }) {
  if (!a) return busy ? <span className="inline-flex items-center gap-1.5 text-xs font-normal text-muted-foreground"><Loader2 className="size-3.5 animate-spin" />Grading</span> : null;
  const mine = a.grade === "U" && own ? own : null, g = mine ?? a.grade;
  return (
    <span className="flex flex-col items-end gap-0.5 text-right">
      <span data-grade={g} className={cn("inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-semibold whitespace-nowrap", TONE[g])}>{g === "U" ? "Ungraded" : `Grade ${g}`}<span className="font-medium">{mine ? "by you" : a.labels[0] === "Overpriced" ? "Overpriced" : GRADE_NAME[g]}</span></span>
      {!mine && a.grade !== "U" && <span className="text-xs font-normal text-muted-foreground">{a.confidence} confidence</span>}
    </span>
  );
}
