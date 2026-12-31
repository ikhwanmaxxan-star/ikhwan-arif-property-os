"use client";

import { useState } from "react";
import { CalendarPlus, Check, FileText, Paperclip, Pencil, RefreshCw, SlidersHorizontal, Trash2, Undo2, Upload } from "lucide-react";
import { day, today } from "@/lib/calc";
import { FILE_KINDS, dueText, type CompanyFile, type Item } from "@/lib/compliance";
import { removeFiles, upload } from "@/lib/files";
import { createClient } from "@/lib/supabase/client";
import { Confirm, Dialog, Field, ok, useSave } from "./ui";

const ACCEPT = "application/pdf,image/jpeg,image/png,image/webp";
const reader = (form: HTMLFormElement) => { const f = new FormData(form); return { text: (k: string) => String(f.get(k) ?? "").trim() || null, file: f.get("file") as File | null, on: (k: string) => f.get(k) === "on" }; };
const paper = (file: File | null) => { if (file?.size && file.type !== "application/pdf" && !file.type.startsWith("image/")) throw new Error("Use a PDF or a photo."); return file?.size ? upload(file, "company") : null; };

export type Setup = { incorporated_on: string | null; from: string | null; fy_start: number; cp204: boolean };
function SetupForm({ s, close }: { s: Setup; close?: () => void }) {
  const { busy, run } = useSave();
  return (
    <form className="grid gap-4" onSubmit={(ev) => {
      ev.preventDefault(); const f = reader(ev.currentTarget);
      run(async () => {
        const born = f.text("incorporated_on"); if (!born || born > today()) throw new Error("The registration date cannot be in the future.");
        const db = createClient(), { data } = await db.auth.getUser(); if (!data.user) throw new Error("Your session has ended. Log in again.");
        await ok(db.from("settings").upsert({ user_id: data.user.id, incorporated_on: born, fy_start: Number(f.text("fy_start")), cp204: f.on("cp204"), calendar_from: s.from ?? today() }));
      }, "Company calendar saved", close);
    }}>
      <Field label="Company registered on" hint="The incorporation date on your SSM certificate"><input type="date" name="incorporated_on" required max={today()} defaultValue={s.incorporated_on ?? ""} className="field" /></Field>
      <Field label="Financial year starts in" hint="If accounts close in December, choose January. Finance uses the same setting"><select name="fy_start" defaultValue={s.fy_start} className="field">{Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>{new Date(Date.UTC(2026, i, 1)).toLocaleString("en", { month: "long", timeZone: "UTC" })}</option>)}</select></Field>
      <label className="flex min-h-12 items-start gap-3 py-2 text-sm"><input type="checkbox" name="cp204" defaultChecked={s.cp204} className="mt-0.5 size-5 shrink-0 accent-lamp" /><span><span className="font-medium">The company pays monthly tax instalments (CP204)</span><span className="block text-[13px] text-dim">Leave this off if you are not sure, and ask your tax agent</span></span></label>
      <button className="btn btn-main justify-self-start" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
    </form>
  );
}
export const StartCalendar = ({ s }: { s: Setup }) => <section aria-label="Set up the calendar" className="panel max-w-xl p-6 sm:p-8"><h2 className="text-xl font-semibold">Set up the calendar</h2><p className="mt-2 mb-6 text-dim">Two details from your SSM papers are enough to work out the company&apos;s yearly dates.</p><SetupForm s={s} /></section>;
export const EditCalendar = ({ s }: { s: Setup }) => <Dialog title="Company details" className="btn" button={<><SlidersHorizontal className="size-4" />Company details</>}>{(close) => <SetupForm s={s} close={close} />}</Dialog>;

export const AddDate = () => <Dialog title="Add a date" className="btn btn-main" button={<><CalendarPlus className="size-4" />Add a date</>}>{(close) => <OwnForm close={close} />}</Dialog>;
function OwnForm({ close }: { close: () => void }) {
  const { busy, run } = useSave();
  return (
    <form className="grid gap-4" onSubmit={(ev) => { ev.preventDefault(); const f = reader(ev.currentTarget); run(async () => { if (!f.text("title")) throw new Error("Write what has to be done."); await ok(createClient().from("filings").insert({ key: `own:${crypto.randomUUID()}`, title: f.text("title"), due_on: f.text("due_on"), notes: f.text("notes") })); }, "Date added", close); }}>
      <Field label="What has to be done"><input name="title" required maxLength={160} placeholder="Example: Renew office insurance" className="field" /></Field>
      <Field label="Due date"><input type="date" name="due_on" required className="field" /></Field>
      <Field label="Notes"><input name="notes" maxLength={1000} className="field" /></Field>
      <button className="btn btn-main" disabled={busy}>{busy ? "Saving…" : "Add date"}</button>
    </form>
  );
}

/** Writes one legal date. Own dates exist already; a legal one gets its row the first time it is touched. */
const save = async (i: Item, row: Record<string, unknown>) => ok(createClient().from("filings").upsert({ key: i.key, title: i.filing?.title ?? null, due_on: i.filing?.due_on ?? null, ...row }, { onConflict: "user_id,key" }));

function DoneForm({ i, close }: { i: Item; close: () => void }) {
  const { busy, run } = useSave();
  return (
    <form className="grid gap-4" onSubmit={(ev) => {
      ev.preventDefault(); const f = reader(ev.currentTarget);
      run(async () => {
        const on = f.text("done_on")!; if (on > today()) throw new Error("The date it was done cannot be in the future.");
        const path = await paper(f.file), old = i.filing?.receipt_path;
        try { await save(i, { done_on: on, skipped: false, reference: f.text("reference"), notes: f.text("notes"), receipt_path: path ?? old ?? null }); } catch (x) { await removeFiles([path]); throw x; }
        if (path && old) await removeFiles([old]);
      }, "Marked as done", close);
    }}>
      <p className="text-dim">{i.name}</p>
      <Field label="Done on"><input type="date" name="done_on" required max={today()} defaultValue={i.filing?.done_on ?? today()} className="field" /></Field>
      <Field label="Reference no."><input name="reference" maxLength={80} defaultValue={i.filing?.reference ?? ""} className="field" /></Field>
      <Field label="Proof" hint={i.filing?.receipt_path ? "Choose a new file to replace the current one" : "The receipt or acknowledgement, as a PDF or photo"}><input type="file" name="file" accept={ACCEPT} className="field text-sm!" /></Field>
      <Field label="Notes"><input name="notes" maxLength={1000} defaultValue={i.filing?.notes ?? ""} className="field" /></Field>
      <button className="btn btn-main" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
    </form>
  );
}
function MoveForm({ i, close }: { i: Item; close: () => void }) {
  const { busy, run } = useSave(), own = i.filing?.title != null, [skip, setSkip] = useState(false);
  return (
    <form className="grid gap-4" onSubmit={(ev) => { ev.preventDefault(); const f = reader(ev.currentTarget); run(async () => { if (skip && !f.text("notes")) throw new Error("Write why it is not needed."); await save(i, skip ? { skipped: true, notes: f.text("notes") } : { due_on: f.text("due_on"), notes: f.text("notes") }); }, skip ? "Marked as not needed" : "Date changed", close); }}>
      <p className="text-dim">{i.name}</p>
      {!own && <Field label="Change"><select value={skip ? "skip" : "move"} onChange={(e) => setSkip(e.target.value === "skip")} className="field"><option value="move">The due date is different</option><option value="skip">Not needed for Al-Arf</option></select></Field>}
      {!skip && <Field label="Due date" hint={own ? undefined : "Use this when SSM, LHDN or your accountant gave a different date"}><input type="date" name="due_on" required defaultValue={i.due} className="field" /></Field>}
      <Field label={skip ? "Why it is not needed" : "Notes"} hint={skip ? "Example: The secretary confirmed it on the phone" : undefined}><input name="notes" required={skip} maxLength={1000} defaultValue={i.filing?.notes ?? ""} className="field" /></Field>
      <button className="btn btn-main" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
    </form>
  );
}

export function Dates({ title, note, list }: { title: string; note?: string; list: Item[] }) {
  const { busy, run } = useSave();
  if (!list.length) return null;
  return (
    <section aria-label={title}><h2 className="text-xl font-semibold">{title} <span className="num ml-1 font-normal text-dim">{list.length}</span></h2>{note && <p className="mt-1 max-w-2xl text-sm text-dim">{note}</p>}
      <ul className="panel mt-3 divide-y divide-line px-4 sm:px-6">{list.map((i) => { const f = i.filing, closed = i.state === "done" || i.state === "skipped", own = f?.title != null; return (
        <li key={i.key} className="flex flex-wrap items-start gap-x-4 gap-y-3 py-4">
          <div className="min-w-0 flex-1 basis-64"><p className="font-medium break-words">{i.name}</p>
            <p className="mt-0.5 text-sm"><span className={i.state === "late" ? "text-bad" : i.state === "soon" ? "text-lamp" : "text-dim"}>{i.state === "done" ? `Done on ${day(f!.done_on)}` : i.state === "skipped" ? "Not needed" : i.state === "before" ? `Was due ${day(i.due)}` : `${day(i.due)} · ${dueText(i.left)}`}</span><span className="text-dim"> · {i.to}</span></p>
            {!closed && i.text && !own && <p className="mt-1.5 max-w-xl text-sm text-dim">{i.text}</p>}
            {(i.usual || f?.reference || f?.notes) && <p className="mt-1 text-sm break-words text-dim">{[i.usual && !closed && `Usually ${day(i.usual)}`, f?.reference && `Reference ${f.reference}`, f?.notes].filter(Boolean).join(" · ")}</p>}
            {f?.receipt && <a href={f.receipt} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-sm underline underline-offset-4"><Paperclip className="size-3.5" />View proof</a>}
            {i.state === "done" && !f?.receipt_path && <span className="mt-1 block text-sm text-lamp">No proof attached</span>}</div>
          <div className="flex items-center gap-1">
            {!closed && <Dialog title="Mark as done" className="btn" button={<><Check className="size-4" />Done</>}>{(close) => <DoneForm i={i} close={close} />}</Dialog>}
            {i.state === "done" && <Dialog title="Edit" label="Edit" className="btn btn-icon" button={<Pencil className="size-4" />}>{(close) => <DoneForm i={i} close={close} />}</Dialog>}
            {!closed && <Dialog title="Change this date" label="Change this date" className="btn btn-icon" button={<Pencil className="size-4" />}>{(close) => <MoveForm i={i} close={close} />}</Dialog>}
            {closed && <Confirm title="Put this back on the list?" text={`${i.name} will show as not done again. Any proof stays attached.`} verb="Put back" label="Put back on the list" busy={busy} className="btn btn-icon" button={<Undo2 className="size-4" />} action={() => run(() => save(i, { done_on: null, skipped: false }), "Back on the list")} />}
            {own && !closed && <Confirm title="Delete this date?" text={`${i.name}, ${day(i.due)}.`} label="Delete this date" busy={busy} className="btn btn-icon" button={<Trash2 className="size-4" />} action={() => run(async () => { await ok(createClient().from("filings").delete().eq("key", i.key)); await removeFiles([f?.receipt_path]); }, "Date deleted")} />}
          </div>
        </li>); })}</ul>
    </section>
  );
}

function FileForm({ f, renew, close }: { f?: CompanyFile; renew?: boolean; close: () => void }) {
  const { busy, run } = useSave(), fresh = !f || renew;
  return (
    <form className="grid gap-4 sm:grid-cols-2" onSubmit={(ev) => {
      ev.preventDefault(); const r = reader(ev.currentTarget);
      run(async () => {
        if (fresh && !r.file?.size) throw new Error("Choose a file first.");
        if (!r.text("name")) throw new Error("Give the paper a name.");
        const db = createClient(), path = await paper(r.file), row = { kind: r.text("kind"), name: r.text("name"), number: r.text("number"), expires_on: r.text("expires_on"), notes: r.text("notes") };
        try { await ok(fresh ? db.from("company_files").insert({ ...row, path }) : db.from("company_files").update(row).eq("id", f!.id)); } catch (x) { await removeFiles([path]); throw x; }
        if (renew) await ok(db.from("company_files").update({ replaced: true }).eq("id", f!.id));
      }, renew ? "New version saved" : fresh ? "Paper saved" : "Paper updated", close);
    }}>
      <Field label="Type"><select name="kind" defaultValue={f?.kind} className="field">{FILE_KINDS.map((k) => <option key={k}>{k}</option>)}</select></Field>
      <Field label="Name"><input name="name" required maxLength={160} defaultValue={f?.name} placeholder="Example: Section 14 certificate" className="field" /></Field>
      <Field label="Number"><input name="number" maxLength={80} defaultValue={(!renew && f?.number) || ""} className="field" /></Field>
      <Field label="Runs out on" hint="Leave empty if it never does"><input type="date" name="expires_on" defaultValue={(!renew && f?.expires_on) || ""} className="field" /></Field>
      <Field label="Notes" className="sm:col-span-2"><input name="notes" maxLength={1000} defaultValue={f?.notes ?? ""} className="field" /></Field>
      {fresh && <Field label="File" hint={renew ? "The old one stays on record under Older versions" : "PDF or photo up to 50MB. Only you can open it"} className="sm:col-span-2"><input type="file" name="file" required accept={ACCEPT} className="field text-sm!" /></Field>}
      <button className="btn btn-main sm:col-span-2" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
    </form>
  );
}
export const AddFile = () => <Dialog title="Add a company paper" className="btn btn-main" button={<><Upload className="size-4" />Add a paper</>}>{(close) => <FileForm close={close} />}</Dialog>;

export function Papers({ list, warn }: { list: CompanyFile[]; warn: Record<string, number> }) {
  const { busy, run } = useSave();
  return (
    <ul className="panel divide-y divide-line px-4 sm:px-6">{list.map((f) => { const left = warn[f.id]; return (
      <li key={f.id} className="flex items-center gap-3 py-3.5"><FileText className="size-5 shrink-0 text-lamp" />
        <div className="min-w-0 flex-1"><p className="font-medium break-words">{f.src ? <a href={f.src} target="_blank" rel="noreferrer" className="hover:underline hover:underline-offset-4">{f.name}</a> : f.name}</p>
          <p className="text-sm break-words text-dim">{[f.kind, f.number, f.notes].filter(Boolean).join(" · ")}</p>
          {f.expires_on && <p className={`text-sm ${f.replaced || left === undefined ? "text-dim" : left < 0 ? "text-bad" : "text-lamp"}`}>{f.expires_on < today() ? "Ran out" : "Runs out"} {day(f.expires_on)}</p>}</div>
        <div className="-mr-2 flex">{!f.replaced && <><Dialog title="Add the renewed version" label="Renew" className="btn btn-icon" button={<RefreshCw className="size-4" />}>{(close) => <FileForm f={f} renew close={close} />}</Dialog><Dialog title="Edit paper" label="Edit paper" className="btn btn-icon" button={<Pencil className="size-4" />}>{(close) => <FileForm f={f} close={close} />}</Dialog></>}
          <Confirm title="Delete this paper?" text={`${f.name}. The file cannot be recovered.`} label="Delete paper" busy={busy} className="btn btn-icon" button={<Trash2 className="size-4" />} action={() => run(async () => { await ok(createClient().from("company_files").delete().eq("id", f.id)); await removeFiles([f.path]); }, "Paper deleted")} /></div>
      </li>); })}</ul>
  );
}
