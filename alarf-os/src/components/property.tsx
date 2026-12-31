"use client";

import Link from "next/link";
import { useState } from "react";
import { Calculator, CheckCircle2, ChevronRight, Circle, CircleAlert, Pencil, Plus, Trash2, TriangleAlert, Upload } from "lucide-react";
import { STATUSES, day, readRM, today, type Status } from "@/lib/calc";
import { late, type Note } from "@/lib/property";
import { createClient } from "@/lib/supabase/client";
import type { Person, Project, Task } from "@/lib/types";
import { en } from "@/lib/words";
import { ExpenseForm } from "./project-tabs";
import { Confirm, Dialog, Field, Money, PersonSelect, ok, useSave } from "./ui";

function TaskForm({ projectId, people, t, close }: { projectId: string; people: Person[]; t?: Task; close: () => void }) {
  const { busy, run } = useSave();
  return (
    <form className="grid gap-4 sm:grid-cols-2" onSubmit={(ev) => {
      ev.preventDefault();
      const f = new FormData(ev.currentTarget), text = (k: string) => String(f.get(k) ?? "").trim() || null;
      run(async () => {
        const row = { project_id: projectId, title: text("title"), due_on: text("due_on"), staff_id: text("staff_id"), notes: text("notes") }, db = createClient();
        if (!row.title) throw new Error("Write what has to be done.");
        await ok(t ? db.from("tasks").update(row).eq("id", t.id).select("id").single() : db.from("tasks").insert(row));
      }, t ? "Task updated" : "Task added", close);
    }}>
      <Field label="What has to be done" className="sm:col-span-2"><input name="title" required autoFocus maxLength={160} defaultValue={t?.title} className="field" /></Field>
      <Field label="Given to"><PersonSelect name="staff_id" people={people} value={t?.staff_id} /></Field>
      <Field label="Due date" hint="Shown in your reminders from that day"><input type="date" name="due_on" defaultValue={t?.due_on ?? ""} className="field" /></Field>
      <Field label="Notes" className="sm:col-span-2"><textarea name="notes" rows={2} maxLength={1000} defaultValue={t?.notes ?? ""} className="field" /></Field>
      <button className="btn btn-main sm:col-span-2" disabled={busy}>{busy ? "Saving…" : "Save task"}</button>
    </form>
  );
}
export const AddTask = ({ projectId, people, main }: { projectId: string; people: Person[]; main?: boolean }) => <Dialog title="Add task" className={main ? "btn btn-main" : "btn"} button={<><Plus className="size-4" />Add task</>}>{(close) => <TaskForm projectId={projectId} people={people} close={close} />}</Dialog>;

function TaskRow({ t, people }: { t: Task; people: Person[] }) {
  const { busy, run } = useSave(), who = t.staff_id ? people.find((x) => x.id === t.staff_id)?.name : "You", done = Boolean(t.done_at), old = late(t);
  return (
    <li className="flex items-center gap-1 py-2">
      <button type="button" className="btn btn-icon -ml-2" disabled={busy} aria-label={`${done ? "Reopen" : "Mark as done"}: ${t.title}`} onClick={() => run(() => ok(createClient().from("tasks").update({ done_at: done ? null : new Date().toISOString() }).eq("id", t.id).select("id").single()), done ? "Task reopened" : "Task done")}>{done ? <CheckCircle2 className="size-5 text-good" /> : <Circle className="size-5" />}</button>
      <div className="min-w-0 flex-1 py-1"><p className={`break-words ${done ? "text-dim line-through" : "font-medium"}`}>{t.title}</p>
        <p className="text-sm break-words text-dim">{who}{t.due_on && <> · <span className={old ? "text-bad" : ""}>{old ? "Late, was due" : "Due"} {day(t.due_on)}</span></>}{t.notes && ` · ${t.notes}`}</p></div>
      <Dialog title="Edit task" label={`Edit task: ${t.title}`} className="btn btn-icon" button={<Pencil className="size-4" />}>{(close) => <TaskForm projectId={t.project_id} people={people} t={t} close={close} />}</Dialog>
      <Confirm title="Delete this task?" text={t.title} label={`Delete task: ${t.title}`} busy={busy} className="btn btn-icon -mr-2" button={<Trash2 className="size-4" />} action={() => run(() => ok(createClient().from("tasks").delete().eq("id", t.id)), "Task deleted")} />
    </li>
  );
}

export function Tasks({ projectId, list, people }: { projectId: string; list: Task[]; people: Person[] }) {
  const open = list.filter((t) => !t.done_at), done = list.filter((t) => t.done_at).sort((a, b) => b.done_at!.localeCompare(a.done_at!));
  return (
    <section aria-label="Tasks"><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-semibold">Tasks <span className="num ml-1 font-normal text-dim">{open.length}</span></h2><AddTask projectId={projectId} people={people} main /></div>
      {open.length ? <ul className="panel divide-y divide-line px-4">{open.map((t) => <TaskRow key={t.id} t={t} people={people} />)}</ul> : <p className="panel px-5 py-10 text-center text-dim">{done.length ? "Everything is done." : "No tasks yet. Add what has to be done for this house and who does it."}</p>}
      {done.length > 0 && <details className="mt-6"><summary className="flex min-h-11 cursor-pointer items-center font-medium">Done ({done.length})</summary><ul className="panel mt-2 divide-y divide-line px-4">{done.map((t) => <TaskRow key={t.id} t={t} people={people} />)}</ul></details>}
    </section>
  );
}

function StatusForm({ p, close }: { p: Project; close: () => void }) {
  const { busy, run } = useSave(), [status, setStatus] = useState<Status>(p.status), sold = status === "Terjual";
  return (
    <form className="grid gap-4 sm:grid-cols-2" onSubmit={(ev) => {
      ev.preventDefault();
      const f = new FormData(ev.currentTarget);
      run(async () => {
        const price = sold ? readRM(String(f.get("sale_price") ?? "")) : null, on = sold ? String(f.get("sold_date")) : null;
        if (sold && !price) throw new Error("The sale price is not valid. Example: 250,000");
        if (on && on > today()) throw new Error("The date cannot be later than today. Mark it once it has happened.");
        await ok(createClient().from("projects").update({ status, sale_price: price, sold_date: on, ...(sold ? {} : { spa_date: null, loan_date: null, paid_date: null }) }).eq("id", p.id).select("id").single());
      }, `Status: ${en(status)}`, close);
    }}>
      <Field label="Status" className="sm:col-span-2"><select value={status} onChange={(e) => setStatus(e.target.value as Status)} className="field">{STATUSES.map((s) => <option key={s} value={s}>{en(s)}</option>)}</select></Field>
      {sold && <><Field label="Sale price"><Money name="sale_price" required defaultValue={p.sale_price ?? ""} /></Field><Field label="Sold on" hint="The day the buyer booked"><input type="date" name="sold_date" required max={today()} defaultValue={p.sold_date ?? today()} className="field" /></Field></>}
      {p.status === "Terjual" && !sold && <p className="text-sm text-lamp sm:col-span-2">This removes the sale price, booking, SPA, loan and money received dates.</p>}
      <button className="btn btn-main sm:col-span-2" disabled={busy}>{busy ? "Saving…" : "Save status"}</button>
    </form>
  );
}

/** The things done most often, one tap from the overview. */
export function QuickActions({ p, people }: { p: Project; people: Person[] }) {
  return (
    <div role="group" aria-label="Quick actions" className="mt-5 flex flex-wrap gap-2">
      {!p.closed_on && <Dialog title="Record expense" className="btn btn-main" button={<><Plus className="size-4" />Add expense</>}>{(close) => <ExpenseForm projectId={p.id} close={close} />}</Dialog>}
      <AddTask projectId={p.id} people={people} />
      {!p.closed_on && <Dialog title="Update status" className="btn" button={<><Pencil className="size-4" />Update status</>}>{(close) => <StatusForm p={p} close={close} />}</Dialog>}
      <Link href="?tab=dokumen" scroll={false} className="btn"><Upload className="size-4" />Upload document</Link>
      <Link href="?tab=kira" scroll={false} className="btn"><Calculator className="size-4" />Financial breakdown</Link>
    </div>
  );
}

const LOOK = { bad: [TriangleAlert, "text-bad", "Urgent: "], warn: [CircleAlert, "text-lamp", "Warning: "], todo: [null, "", ""] } as const;
export function Attention({ list }: { list: Note[] }) {
  const row = (n: Note) => { const [Icon, tone, say] = LOOK[n.level]; return <li key={n.title}><Link href={n.href} scroll={!n.href.includes("?tab")} className="group flex min-h-12 items-center gap-3.5 py-3">{Icon && <Icon className={`size-5 shrink-0 ${tone}`} aria-hidden />}<span className="min-w-0 flex-1"><span className="sr-only">{say}</span><span className="block font-medium break-words group-hover:underline group-hover:underline-offset-4">{n.title}</span><span className="block text-sm break-words text-dim">{n.note}</span></span><ChevronRight className="size-5 shrink-0 text-dim" aria-hidden /></Link></li>; };
  const urgent = list.filter((n) => n.level !== "todo"), todo = list.filter((n) => n.level === "todo");
  if (!list.length) return null;
  return (
    <div className={`mt-5 grid gap-5 ${urgent.length && todo.length ? "lg:grid-cols-2" : ""}`}>
      {urgent.length > 0 && <section aria-label="Warnings" className="panel px-5 py-5 sm:px-7"><h2 className="mb-1 font-medium">Warnings</h2><ul className="divide-y divide-line">{urgent.map(row)}</ul></section>}
      {todo.length > 0 && <section aria-label="Still to do" className="panel px-5 py-5 sm:px-7"><h2 className="mb-1 font-medium">Still to do</h2><ul className="divide-y divide-line">{todo.map(row)}</ul></section>}
    </div>
  );
}
