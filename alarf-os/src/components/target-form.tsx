"use client";

import { readRM } from "@/lib/calc";
import { createClient } from "@/lib/supabase/client";
import type { Settings } from "@/lib/types";
import { Dialog, Field, Money, ok, useSave } from "./ui";

export function TargetForm({ s, year }: { s: Settings; year: number }) {
  const { busy, run } = useSave(), now = s.targets[year];
  return (
    <Dialog title={`Profit target for ${year}`} button={now ? "Change target" : "Set a target"} className={now ? "btn" : "btn btn-main"}>
      {(close) => (
        <form className="grid gap-5" onSubmit={(e) => {
          e.preventDefault();
          const t = String(new FormData(e.currentTarget).get("target")).trim();
          run(async () => {
            const n = t ? readRM(t) : null;
            if (t && !n) throw new Error("The target is not valid. Example: 500,000");
            const db = createClient(), { data } = await db.auth.getUser(), targets = { ...s.targets };
            if (n) targets[year] = n; else delete targets[year];
            await ok(db.from("settings").upsert({ user_id: data.user?.id, company: s.company, targets }));
          }, n(t), close);
        }}>
          <Field label="Profit you want this year" hint="Leave it empty to remove the target"><Money name="target" defaultValue={now ?? ""} autoFocus /></Field>
          <button className="btn btn-main justify-self-end" disabled={busy}>Save target</button>
        </form>
      )}
    </Dialog>
  );
}
const n = (t: string) => (t ? "Target saved" : "Target removed");
