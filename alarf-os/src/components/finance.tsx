"use client";

import { useState } from "react";
import { Paperclip, Pencil, Plus, Trash2 } from "lucide-react";
import { day, readRM, rm, today } from "@/lib/calc";
import { removeFiles, upload } from "@/lib/files";
import { INTEREST, LEDGERS, LOAN, REPAY, TAX, ledger, type Entry, type Tax } from "@/lib/finance";
import { createClient } from "@/lib/supabase/client";
import { Confirm, Dialog, Field, Money, ok, useSave } from "./ui";

function EntryForm({ e, lenders, close }: { e?: Entry; lenders: string[]; close: () => void }) {
  const { busy, run } = useSave(), [name, setName] = useState(e?.ledger ?? ""), [tax, setTax] = useState<Tax | null>(e?.tax ?? null);
  const l = name ? ledger(name) : null, loan = [LOAN, REPAY, INTEREST].includes(name), split = name === REPAY && !e;
  return (
    <form className="grid gap-4 sm:grid-cols-2" onSubmit={(ev) => {
      ev.preventDefault();
      const f = new FormData(ev.currentTarget), text = (k: string) => String(f.get(k) ?? "").trim() || null, file = f.get("receipt") as File;
      run(async () => {
        const amount = readRM(text("amount") ?? ""), extra = split && text("interest") ? readRM(text("interest")!) : 0;
        if (!l) throw new Error("Choose a ledger.");
        if (!amount) throw new Error("The amount is not valid. Example: 1,250.50");
        if (extra === null) throw new Error("The interest is not valid. Example: 350");
        if (extra >= amount) throw new Error("The interest must be less than the amount paid. If all of it is interest, choose the interest ledger.");
        if (loan && !text("party")) throw new Error("Enter the name of the bank or lender.");
        const receipt = file?.size ? await upload(file, "finance") : null, db = createClient();
        const row = { on_date: text("on_date"), ledger: name, amount: Math.round((amount - extra) * 100) / 100, tax: l.tax && (tax ?? l.tax), account: text("account"), party: text("party"), reference: text("reference"), notes: text("notes"), receipt_path: receipt ?? e?.receipt_path ?? null };
        try { await ok(e ? db.from("entries").update(row).eq("id", e.id) : db.from("entries").insert(extra ? [row, { ...row, ledger: INTEREST, amount: extra, tax: "full", receipt_path: null }] : [row])); }
        catch (x) { await removeFiles([receipt]); throw x; }
        if (receipt && e?.receipt_path) await removeFiles([e.receipt_path]);
      }, e ? "Entry updated" : "Entry recorded", close);
    }}>
      <Field label="Ledger" hint={l?.hint ?? (l ? undefined : "For a flip house, record the cost in that project's Expenses instead")} className="sm:col-span-2">
        <select value={name} required onChange={(ev) => { setName(ev.target.value); setTax(null); }} className="field"><option value="">Choose a ledger</option>{LEDGERS.map(([group, list]) => <optgroup key={group} label={group}>{list.map((x) => <option key={x.name}>{x.name}</option>)}</optgroup>)}</select>
      </Field>
      <Field label={split ? "Total paid" : "Amount"}><Money name="amount" required defaultValue={e?.amount} /></Field>
      <Field label="Date"><input type="date" name="on_date" required defaultValue={e?.on_date ?? today()} className="field" /></Field>
      {split && <Field label="Interest or profit in this payment" hint="Your bank statement shows it. It is saved as its own entry, because only this part can be deducted" className="sm:col-span-2"><Money name="interest" /></Field>}
      <Field label={loan ? "Bank or lender" : l?.flow === "in" ? "Received from" : "Paid to"} hint={loan ? "Use the same name each time, so the balance adds up" : undefined}><input name="party" maxLength={160} list={loan ? "lenders" : undefined} defaultValue={e?.party ?? ""} className="field" /></Field>
      <Field label={l?.flow === "in" ? "Received in" : "Paid from"}><select name="account" defaultValue={e?.account ?? "Bank"} className="field"><option>Bank</option><option>Cash</option></select></Field>
      <datalist id="lenders">{lenders.map((x) => <option key={x} value={x} />)}</datalist>
      {l?.tax && <Field label="For tax" hint={TAX[tax ?? l.tax].text} className="sm:col-span-2"><select value={tax ?? l.tax} onChange={(ev) => setTax(ev.target.value as Tax)} className="field">{Object.entries(TAX).map(([k, t]) => <option key={k} value={k}>{t.name}</option>)}</select></Field>}
      <Field label="Reference no."><input name="reference" maxLength={80} defaultValue={e?.reference ?? ""} className="field" /></Field>
      <Field label="Details"><input name="notes" maxLength={1000} defaultValue={e?.notes ?? ""} className="field" /></Field>
      <Field label="Receipt or invoice" hint={e?.receipt_path ? "Choose a new file to replace the current one" : "Photo or PDF. Keep one for every cost you deduct"} className="sm:col-span-2"><input type="file" name="receipt" accept="image/jpeg,image/png,image/webp,application/pdf" className="field text-sm!" /></Field>
      <button className="btn btn-main sm:col-span-2" disabled={busy}>{busy ? "Saving…" : "Save entry"}</button>
    </form>
  );
}
export const NewEntry = ({ lenders }: { lenders: string[] }) => <Dialog title="New entry" button={<><Plus className="size-4" />New entry</>} className="btn btn-main">{(close) => <EntryForm lenders={lenders} close={close} />}</Dialog>;

export function Entries({ list, lenders }: { list: Entry[]; lenders: string[] }) {
  const { busy, run } = useSave();
  return (
    <ul className="panel divide-y divide-line px-4 sm:px-6">{list.map((e) => { const l = ledger(e.ledger); return (
      <li key={e.id} className="flex items-center gap-2 py-3.5">
        <div className="min-w-0 flex-1"><p className="font-medium break-words">{e.ledger}{e.party && <span className="font-normal text-dim"> · {e.party}</span>}</p><p className="text-sm break-words text-dim">{[day(e.on_date), e.account, e.tax && TAX[e.tax].name, e.reference, e.notes].filter(Boolean).join(" · ")}</p>
          {e.receipt ? <a href={e.receipt} target="_blank" rel="noreferrer" className="mt-0.5 inline-flex items-center gap-1 text-sm underline underline-offset-4"><Paperclip className="size-3.5" />View receipt</a> : (e.tax === "full" || e.tax === "half") && <span className="mt-0.5 block text-sm text-lamp">No receipt yet</span>}</div>
        <p className="num text-right font-semibold">{l.flow === "in" ? "+" : "−"}{rm(e.amount)}</p>
        <div className="-mr-2 flex"><Dialog title="Edit entry" button={<Pencil className="size-4" />} label="Edit entry" className="btn btn-icon">{(close) => <EntryForm e={e} lenders={lenders} close={close} />}</Dialog>
          <Confirm title="Delete this entry?" text={`${e.ledger}, ${rm(e.amount)}. Its receipt will be deleted too.`} label="Delete entry" className="btn btn-icon" busy={busy} button={<Trash2 className="size-4" />} action={() => run(async () => { await ok(createClient().from("entries").delete().eq("id", e.id)); await removeFiles([e.receipt_path]); }, "Entry deleted")} /></div>
      </li>); })}</ul>
  );
}
