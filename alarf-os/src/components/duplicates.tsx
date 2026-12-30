"use client";

import Link from "next/link";
import { CopyCheck } from "lucide-react";
import { POLICY, dayNo, rm } from "@/lib/calc";
import { alike, fromEntry, fromExpense, pairKey, pairText, type Item, type Pair } from "@/lib/duplicates";
import { createClient } from "@/lib/supabase/client";
import { ok, useSave } from "./ui";

const shift = (d: string, n: number) => new Date((dayNo(d) + n) * 864e5).toISOString().slice(0, 10);
const same = (a: Item, b: Item) => a.kind === b.kind && a.on === b.on && a.party === b.party && a.project === b.project;

/** Looks for a record that seems to be the same payment, before a new one is saved. */
export async function lookAlike(x: Item): Promise<Item[]> {
  const db = createClient(), from = shift(x.on, -POLICY.duplicateDays), to = shift(x.on, POLICY.duplicateDays);
  const [e, b] = await Promise.all([
    ok(db.from("expenses").select("id,amount,spent_on,paid_to,category,project_id,projects(no)").eq("amount", x.amount).eq("refund", false).is("voided_at", null).gte("spent_on", from).lte("spent_on", to).limit(200)),
    ok(db.from("entries").select("id,amount,on_date,party,ledger").eq("amount", x.amount).is("voided_at", null).not("tax", "is", null).gte("on_date", from).lte("on_date", to).limit(200)),
  ]);
  const costs = (e ?? []).map((r) => fromExpense(r, (r.projects as unknown as { no: number } | null)?.no)), books = (b ?? []).map((r) => fromEntry(r));
  return [...costs, ...books].filter((y) => y.id !== x.id && (x.project ? (y.project ? same(x, y) : alike(x, y)) : y.project ? alike(y, x) : same(x, y)));
}
/** Remembers that these are separate costs, so they are not pointed out again. */
export const keepBoth = (id: string, others: Item[]) => ok(createClient().from("duplicate_reviews").upsert(others.map((o) => { const [a, b] = pairKey(id, o.id).split("|"); return { a, b }; }), { ignoreDuplicates: true }));

export const AlikeWarning = ({ found }: { found: Item[] }) => <div role="alert" className="rounded-xl bg-raised px-4 py-3 text-sm sm:col-span-2"><p className="font-semibold text-lamp">This may already be recorded</p><ul className="mt-1 text-dim">{found.slice(0, 3).map((f) => <li key={f.id}>{pairText(f)} · {rm(f.amount)}</li>)}</ul><p className="mt-1">Recording one payment twice lowers your profit twice. Save it only if this is a different payment.</p></div>;

export function Duplicates({ pairs }: { pairs: Pair[] }) {
  const { busy, run } = useSave();
  if (!pairs.length) return null;
  return (
    <section aria-label="Possible duplicates" className="panel mb-5 p-5 sm:p-7">
      <h2 className="flex items-center gap-2 text-lg font-semibold"><CopyCheck className="size-5 text-lamp" />Possible duplicates</h2>
      <p className="mt-1 text-sm text-dim">These may be one payment recorded twice. Nothing has been removed. If it is one payment, open the record that does not belong and cancel it. A cost of a flip house belongs in its project.</p>
      <ul className="mt-3 divide-y divide-line">{pairs.slice(0, 5).map((d) => (
        <li key={d.a.id + d.b.id} className="py-4"><p className="flex flex-wrap justify-between gap-x-4"><span className="text-sm text-dim">{d.why}</span><b className="num">{rm(d.a.amount)}</b></p>
          {[d.a, d.b].map((i) => <p key={i.id} className="mt-1"><Link href={i.href} className="underline underline-offset-4">{pairText(i)}</Link></p>)}
          <button type="button" className="btn mt-3" disabled={busy} onClick={() => run(() => keepBoth(d.a.id, [d.b]), "Kept as two separate costs")}>Not a duplicate</button></li>))}</ul>
      {pairs.length > 5 && <p className="text-sm text-dim">And {pairs.length - 5} more, shown as you clear these.</p>}
    </section>
  );
}
