"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { STATUSES, TYPES, readRM, today, type Status } from "@/lib/calc";
import type { Draft } from "@/lib/deal";
import { createClient } from "@/lib/supabase/client";
import type { Owner, Person, Project } from "@/lib/types";
import { en } from "@/lib/words";
import { Field, Money, PersonSelect, ok, useSave } from "./ui";

export function ProjectForm({ owners, people, project: p, draft }: { owners: Owner[]; people: Person[]; project?: Project; draft?: Draft }) {
  const router = useRouter(), { busy, run } = useSave(), [status, setStatus] = useState<Status>(p?.status ?? "Deal"), [owner, setOwner] = useState(p?.owner_id ?? "");
  const start = p ?? draft; // figures from the deal calculator, on a new project
  const sold = status === "Terjual";
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget), text = (k: string) => String(f.get(k) ?? "").trim() || null;
    const price = (k: string, label: string) => { const t = text(k); if (!t) return null; const n = readRM(t); if (n === null) throw new Error(`${label} is not valid. Example: 250,000`); return n; };
    run(async () => {
      const db = createClient();
      const row = {
        name: text("name"), area: text("area"), address: text("address"), property_type: text("property_type"), status, notes: text("notes"),
        deal_price: price("deal_price", "Owner's net price"), target_price: price("target_price", "Target price"), reno_budget: price("reno_budget", "Renovation budget"), agent_fee: price("agent_fee", "Agent fees"), snp_fee: price("snp_fee", "Lawyer fees for the S&P"), mutual_fee: price("mutual_fee", "Lawyer fees for the mutual agreement and PA"), sale_price: sold ? price("sale_price", "Sale price") : null,
        deal_date: text("deal_date"), agreement_signed: text("agreement_signed"), poa_signed: text("poa_signed"), ...(sold ? {} : { spa_date: null, loan_date: null, paid_date: null }), agreement_end: text("agreement_end"), poa_end: text("poa_end"), listed_date: text("listed_date"), ready_date: text("ready_date"), sold_date: sold ? text("sold_date") : null, owner_id: owner && owner !== "new" ? owner : null, responsible_id: text("responsible_id"),
      };
      if (!row.name) throw new Error("Enter a project name.");
      if (row.deal_price === null) throw new Error("Enter the owner's net price.");
      if (row.reno_budget === 0) throw new Error("The renovation budget must be more than 0. Leave it empty if there is none yet.");
      if (sold && (!row.sale_price || !row.sold_date)) throw new Error("A sold project needs a sale price and a sold date.");
      if (row.sold_date && [row.deal_date, row.listed_date].some((d) => d && d > row.sold_date!)) throw new Error("The sold date cannot be earlier than the deal date or the advert date.");
      if (row.deal_date && row.ready_date && row.ready_date < row.deal_date) throw new Error("The renovation cannot finish earlier than the deal date.");
      if (row.deal_date && [row.agreement_end, row.poa_end].some((d) => d && d < row.deal_date!)) throw new Error("The agreement or PA cannot end earlier than the deal date.");
      if ((row.agreement_signed && row.agreement_end && row.agreement_signed > row.agreement_end) || (row.poa_signed && row.poa_end && row.poa_signed > row.poa_end)) throw new Error("The signing date cannot be later than the end date.");
      if (owner === "new") {
        if (!text("owner_name")) throw new Error("Enter the new owner's name.");
        const made = await ok(db.from("owners").insert({ name: text("owner_name"), phone: text("owner_phone") }).select("id").single());
        row.owner_id = made!.id; setOwner(made!.id);
      }
      const id = p ? (await ok(db.from("projects").update(row).eq("id", p.id).select("id").single()))!.id : (await ok(db.from("projects").insert(row).select("id").single()))!.id;
      router.push(`/projek/${id}`);
    }, p ? "Project updated" : "Project added");
  };
  return (
    <form onSubmit={submit} className="grid max-w-3xl gap-10">
      <section className="grid gap-4 sm:grid-cols-2">
        <Field label="Project name" hint="Example: Teres Taman Seri Bangi"><input name="name" required maxLength={120} defaultValue={p?.name} className="field" /></Field>
        <Field label="Area" hint="Shown on posters"><input name="area" maxLength={80} defaultValue={p?.area ?? ""} className="field" /></Field>
        <Field label="House type"><select name="property_type" defaultValue={p?.property_type ?? ""} className="field"><option value="">Choose</option>{TYPES.map((t) => <option key={t} value={t}>{en(t)}</option>)}</select></Field>
        <Field label="Status"><select value={status} onChange={(e) => setStatus(e.target.value as Status)} className="field">{STATUSES.map((s) => <option key={s} value={s}>{en(s)}</option>)}</select></Field>
        <Field label="Responsible person" hint="Staff from the Staff page"><PersonSelect name="responsible_id" people={people} value={p?.responsible_id} /></Field>
        <Field label="Full address" hint="For your records only" className="sm:col-span-2"><input name="address" maxLength={500} defaultValue={p?.address ?? ""} className="field" /></Field>
      </section>
      <section className="grid gap-4 sm:grid-cols-2"><h2 className="text-xl font-semibold sm:col-span-2">Prices and dates</h2>
        <Field label="Owner's net price" hint="What the owner receives when the house is sold"><Money name="deal_price" required defaultValue={start?.deal_price} /></Field>
        <Field label="Deal date"><input type="date" name="deal_date" defaultValue={p ? (p.deal_date ?? "") : today()} className="field" /></Field>
        <Field label="Target price" hint="Used to estimate the profit before the sale"><Money name="target_price" defaultValue={start?.target_price ?? ""} /></Field>
        <Field label="Renovation finished on" hint="Time to sell is counted from here to the booking"><input type="date" name="ready_date" defaultValue={p?.ready_date ?? ""} className="field" /></Field>
        <Field label="Advertised from" hint="If adverts start after the house is finished, the count starts here"><input type="date" name="listed_date" defaultValue={p?.listed_date ?? ""} className="field" /></Field>
        {sold && <><Field label="Sale price"><Money name="sale_price" required defaultValue={p?.sale_price ?? ""} /></Field><Field label="Sold on" hint="The day the buyer booked"><input type="date" name="sold_date" required defaultValue={p?.sold_date ?? today()} className="field" /></Field></>}
      </section>
      <section className="grid gap-4 sm:grid-cols-2"><div className="sm:col-span-2"><h2 className="text-xl font-semibold">Expected costs</h2><p className="mt-1 text-sm text-dim">Used to estimate the profit before the sale. When you pay one, record it in Expenses as well. It is not counted twice.</p></div>
        <Field label="Renovation budget" hint="You are warned when renovation spending reaches 80%"><Money name="reno_budget" defaultValue={start?.reno_budget ?? ""} /></Field>
        <Field label="Agent fees" hint="Recorded in Expenses as Agent commission"><Money name="agent_fee" defaultValue={start?.agent_fee ?? ""} /></Field>
        <Field label="Lawyer fees for the S&P" hint="Recorded in Expenses as Legal fees"><Money name="snp_fee" defaultValue={start?.snp_fee ?? ""} /></Field>
        <Field label="Lawyer fees for the mutual agreement and PA" hint="Recorded in Expenses as Legal fees"><Money name="mutual_fee" defaultValue={start?.mutual_fee ?? ""} /></Field>
      </section>
      <section className="grid gap-4 sm:grid-cols-2"><h2 className="text-xl font-semibold sm:col-span-2">Agreement and power of attorney</h2>
        <Field label="Mutual agreement signed on" hint="Used to count how long this unit has gone unsold"><input type="date" name="agreement_signed" defaultValue={p?.agreement_signed ?? ""} className="field" /></Field>
        <Field label="Power of attorney signed on"><input type="date" name="poa_signed" defaultValue={p?.poa_signed ?? ""} className="field" /></Field>
        <Field label="Agreement ends" hint="The Dashboard warns you 60 days before"><input type="date" name="agreement_end" defaultValue={p?.agreement_end ?? ""} className="field" /></Field>
        <Field label="Power of attorney ends"><input type="date" name="poa_end" defaultValue={p?.poa_end ?? ""} className="field" /></Field>
      </section>
      <section className="grid gap-4 sm:grid-cols-2"><h2 className="text-xl font-semibold sm:col-span-2">Owner and notes</h2>
        <Field label="House owner" className="sm:col-span-2"><select value={owner} onChange={(e) => setOwner(e.target.value)} className="field"><option value="">Not chosen yet</option><option value="new">Add a new owner</option>{owners.map((o) => <option key={o.id} value={o.id}>{o.name}{o.phone ? ` (${o.phone})` : ""}</option>)}</select></Field>
        {owner === "new" && <><Field label="Owner name"><input name="owner_name" maxLength={160} className="field" /></Field><Field label="Owner phone"><input name="owner_phone" type="tel" maxLength={30} className="field" /></Field></>}
        <Field label="Notes" className="sm:col-span-2"><textarea name="notes" rows={3} maxLength={4000} defaultValue={p?.notes ?? ""} className="field" /></Field>
      </section>
      <div className="flex gap-2"><button className="btn btn-main" disabled={busy}>{busy ? "Saving…" : "Save project"}</button><button type="button" className="btn" onClick={() => router.back()}>Cancel</button></div>
    </form>
  );
}
