"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Download, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { copyOfficial, finishOfficial, startOfficial } from "@/lib/actions/napic";
import { RADAR_STATES } from "@/lib/market";

/** Copies NAPIC's published sales, one state at a time. With `auto` it looks for newer ones by itself and stays silent when there are none. With `first` it starts by itself and shows what it does. */
export function OfficialSales({ auto = false, first = false, label }: { auto?: boolean; first?: boolean; label: string }) {
  const router = useRouter(), busy = useRef(false);
  const [step, setStep] = useState(""), [error, setError] = useState("");
  const run = useCallback(async (quiet: boolean) => {
    if (busy.current) return;
    busy.current = true; setError(""); if (!quiet) setStep("Asking NAPIC for its latest sales");
    try {
      const s = await startOfficial();
      if (!s.ok) throw new Error(s.error);
      if (!s.data) { if (!quiet) toast.success("You already have NAPIC's latest sales"); }
      else {
        for (const [i, state] of RADAR_STATES.entries()) {
          setStep(`Getting sales in ${state} (${i + 1} of ${RADAR_STATES.length}). Keep this page open.`);
          const r = await copyOfficial(s.data.job, state);
          if (!r.ok) throw new Error(r.error);
        }
        setStep("Finishing");
        const f = await finishOfficial(s.data.job, s.data.version);
        if (!f.ok) throw new Error(f.error);
        toast.success(`${f.data.records.toLocaleString()} completed sales from NAPIC are ready`);
      }
      router.refresh();
    } catch (e) { setError(e instanceof Error && e.message ? e.message : "The copy stopped. Try again."); }
    setStep(""); busy.current = false;
  }, [router]);
  useEffect(() => { if (!auto && !first) return; const t = setTimeout(() => void run(auto)); return () => clearTimeout(t); }, [auto, first, run]);
  if (auto && !step && !error) return null;
  return (
    <div className={auto ? "mb-5" : ""}>
      {!auto && <Button type="button" className="bg-brand hover:bg-brand/90" disabled={Boolean(step)} onClick={() => run(false)}>{step ? <Loader2 className="animate-spin" /> : <Download />}{label}</Button>}
      {step && <p role="status" className={auto ? "flex items-center gap-2 rounded-lg bg-brand-soft px-4 py-3 text-sm text-brand" : "mt-3 text-sm text-muted-foreground"}>{auto && <Loader2 className="size-4 shrink-0 animate-spin" />}{step}</p>}
      {error && <p role="alert" className={`rounded-lg bg-warn-soft px-4 py-3 text-sm text-warn ${auto ? "" : "mt-3 text-left"}`}>{error}</p>}
    </div>
  );
}
