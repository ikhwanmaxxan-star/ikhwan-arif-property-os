"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { valueListings } from "@/lib/actions/radar";

/** Estimates listings that have no estimate yet when the page opens. Shows nothing when there is nothing to do. */
export function RadarRefresher() {
  const router = useRouter();
  const [state, setState] = useState<{ done: number; left: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const busy = useRef(false), open = useRef(true);
  useEffect(() => {
    open.current = true;
    if (!busy.current) {
      busy.current = true;
      (async () => {
        let done = 0;
        while (open.current) {
          const r = await valueListings();
          if (!r.ok) throw new Error(r.error);
          done += r.data.checked;
          if (!r.data.left || !r.data.checked) break;
          setState({ done, left: r.data.left });
        }
        if (done) router.refresh();
      })().catch(() => setFailed(true)).finally(() => { setState(null); busy.current = false; });
    }
    return () => { open.current = false; };
  }, [router]);
  if (failed) return <p role="alert" className="mb-5 rounded-lg bg-warn-soft px-4 py-3 text-sm text-warn">The estimates could not be worked out. Reload the page to try again.</p>;
  if (!state) return null;
  return <p role="status" className="mb-5 flex items-center gap-2 rounded-lg bg-brand-soft px-4 py-3 text-sm text-brand"><Loader2 className="size-4 animate-spin" />Comparing prices: {state.done.toLocaleString()} of {(state.done + state.left).toLocaleString()}</p>;
}
