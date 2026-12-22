"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { findDeals } from "@/lib/actions/deals";
import { valueListings } from "@/lib/actions/radar";

/** Runs until every requirement has been checked against the newest listings. Returns how many matches were found. */
export async function matchAll(onStep: (done: number, left: number) => void, alive: () => boolean = () => true) {
  let done = 0, found = 0;
  // Estimates first: a buyer may ask for a price below market. Without them the match says that the price could not be compared.
  while (alive()) { const v = await valueListings(); if (!v.ok || !v.data.left || !v.data.checked) break; }
  while (alive()) {
    const r = await findDeals();
    if (!r.ok) throw new Error(r.error);
    done += r.data.checked; found += r.data.found;
    onStep(done, r.data.left);
    if (!r.data.left || !r.data.checked) break;
  }
  return found;
}

/** Checks new listings and WTB posts when the page opens. Shows nothing when there is nothing to check. */
export function DealRefresher() {
  const router = useRouter();
  const [state, setState] = useState<{ done: number; left: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const once = useRef(false), open = useRef(true);
  useEffect(() => {
    open.current = true;
    if (!once.current) {
      once.current = true;
      matchAll((done, left) => setState({ done, left }), () => open.current).then((found) => { setState(null); if (found) router.refresh(); }).catch(() => { setState(null); setFailed(true); });
    }
    return () => { open.current = false; };
  }, [router]);
  if (failed) return <p role="alert" className="mb-5 rounded-lg bg-warn-soft px-4 py-3 text-sm text-warn">New matches could not be checked. Reload the page to try again.</p>;
  if (!state || !state.left) return null;
  return <p role="status" className="mb-5 flex items-center gap-2 rounded-lg bg-brand-soft px-4 py-3 text-sm text-brand"><Loader2 className="size-4 animate-spin" />Checking requirements against new listings: {state.done.toLocaleString()} of {(state.done + state.left).toLocaleString()}</p>;
}
