"use client";
import { useSyncExternalStore } from "react";
export const VIEWS = ["overview", "compare", "history", "simulator", "goals", "funds", "data", "settings"] as const;
export type View = (typeof VIEWS)[number];
/** Addresses look like #/funds/demo-alpha, so every screen works offline from the one cached page and Back works. */
export const go = (view: View, id?: string) => { location.hash = `/${view}${id ? `/${encodeURIComponent(id)}` : ""}`; };
const sub = (f: () => void) => { addEventListener("hashchange", f); return () => removeEventListener("hashchange", f); };
export function useRoute(): { view: View; id: string | null } {
  const h = useSyncExternalStore(sub, () => location.hash, () => "");
  const [, v, id] = h.split("/");
  return { view: VIEWS.find((x) => x === v) ?? "overview", id: id ? decodeURIComponent(id) : null };
}
