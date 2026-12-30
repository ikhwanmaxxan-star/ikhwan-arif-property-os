"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ExternalLink, FileText, ImagePlus, Archive, ArchiveRestore, Paperclip, Pencil, Plus, Trash2, Upload } from "lucide-react";
import { Compare } from "./compare";
import { CATEGORIES, DOCS, OWNER_PAY, day, readRM, rm, today, videoEmbed } from "@/lib/calc";
import { fromExpense, type Item } from "@/lib/duplicates";
import { removeFiles, upload } from "@/lib/files";
import { createClient } from "@/lib/supabase/client";
import type { Doc, Expense, Media } from "@/lib/types";
import { en } from "@/lib/words";
import { AlikeWarning, keepBoth, lookAlike } from "./duplicates";
import { CancelRecord, Confirm, Dialog, Field, Money, ok, useSave } from "./ui";

/* ------------------------------------------------------------------ expenses */
export function ExpenseForm({ projectId, e, close }: { projectId: string; e?: Expense; close: () => void }) {
  const { busy, run } = useSave(), [cat, setCat] = useState(e?.category ?? CATEGORIES[0]), [refund, setRefund] = useState(e?.refund ?? false), [found, setFound] = useState<Item[]>([]);
  return (
    <form className="grid gap-4 sm:grid-cols-2" onChange={() => found.length && setFound([])} onSubmit={(ev) => {
      ev.preventDefault();
      const f = new FormData(ev.currentTarget), text = (k: string) => String(f.get(k) ?? "").trim() || null, file = f.get("receipt") as File;
      run(async () => {
        const amount = readRM(text("amount") ?? "");
        if (!amount) throw new Error("The amount is not valid. Example: 1,250.50");
        const mine = fromExpense({ id: e?.id ?? "", amount, spent_on: text("spent_on")!, paid_to: text("paid_to"), category: cat, project_id: projectId }), changed = !e || amount !== e.amount || text("spent_on") !== e.spent_on || cat !== e.category || refund !== e.refund;
        if (!refund && changed && !found.length) { const seen = await lookAlike(mine); if (seen.length) { setFound(seen); return false; } }
        const receipt = file?.size ? await upload(file, projectId) : null;
        const row = { refund, project_id: projectId, spent_on: text("spent_on"), category: cat, amount, advance: cat === OWNER_PAY && text("advance") === "ya", paid_to: text("paid_to"), notes: text("notes"), ...(receipt ? { receipt_path: receipt } : {}) };
        const db = createClient();
        let id = ""; try { id = (await ok(e ? db.from("expenses").update(row).eq("id", e.id).select("id").single() : db.from("expenses").insert(row).select("id").single()))!.id; }
        catch (x) { await removeFiles([receipt]); throw x; }
        if (receipt && e?.receipt_path) await removeFiles([e.receipt_path]);
        if (found.length) await keepBoth(id, found);
      }, e ? "Expense updated" : "Expense recorded", close);
    }}>
      <Field label="Amount"><Money name="amount" required autoFocus defaultValue={e?.amount} /></Field>
      <Field label="Date"><input type="date" name="spent_on" required defaultValue={e?.spent_on ?? today()} className="field" /></Field>
      <Field label="Category"><select value={cat} onChange={(ev) => setCat(ev.target.value)} className="field">{CATEGORIES.map((c) => <option key={c} value={c}>{en(c)}</option>)}</select></Field>
      <Field label={refund ? "Received from" : "Paid to"}><input name="paid_to" maxLength={160} defaultValue={e?.paid_to ?? ""} className="field" /></Field>
      {cat === OWNER_PAY && <Field label="This payment" hint="Choose what the agreement says" className="sm:col-span-2"><select name="advance" defaultValue={e && !e.advance ? "tidak" : "ya"} className="field"><option value="ya">Taken off the net price</option><option value="tidak">An extra cost, the net price stays the same</option></select></Field>}
      <Field label="Type" hint={refund ? "Money a supplier or contractor gave back. It lowers this project's costs" : undefined} className="sm:col-span-2"><select value={refund ? "refund" : "paid"} onChange={(ev) => setRefund(ev.target.value === "refund")} className="field"><option value="paid">Money paid out</option><option value="refund">Refund, money returned to Al-Arf</option></select></Field>
      <Field label="Notes" className="sm:col-span-2"><input name="notes" maxLength={1000} defaultValue={e?.notes ?? ""} className="field" /></Field>
      <Field label="Receipt" hint={e?.receipt_path ? "Choose a new file to replace the current receipt" : "Photo or PDF"} className="sm:col-span-2"><input type="file" name="receipt" accept="image/jpeg,image/png,image/webp,application/pdf" className="field text-sm!" /></Field>
      {found.length > 0 && <AlikeWarning found={found} />}
      <button className="btn btn-main sm:col-span-2" disabled={busy}>{busy ? "Saving…" : found.length ? "Save anyway" : "Save expense"}</button>
    </form>
  );
}

export function Expenses({ projectId, list, total, locked }: { projectId: string; list: Expense[]; total: number; locked: boolean }) {
  return (
    <section>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3"><div><p className="text-sm text-dim">Total you have paid out</p><p data-testid="spent" className="figure mt-2 text-4xl">{rm(total)}</p></div>
        {locked ? <p className="text-sm text-dim">This project is closed. Reopen it to change its expenses.</p> : <Dialog title="Record expense" button={<><Plus className="size-4" />Record expense</>} className="btn btn-main">{(close) => <ExpenseForm projectId={projectId} close={close} />}</Dialog>}</div>
      {list.length ? <ul className="panel divide-y divide-line px-4">{list.map((e) => (
        <li key={e.id} className="flex items-center gap-2 py-3">
          <div className="min-w-0 flex-1"><p className={e.voided_at ? "text-dim line-through" : "font-medium"}>{en(e.category)}{e.paid_to && <span className="font-normal text-dim"> · {e.paid_to}</span>}</p><p className="text-sm break-words text-dim">{e.voided_at ? `Cancelled: ${e.void_reason}` : [day(e.spent_on), e.refund && "Refund", e.advance && "Taken off the net price", e.notes].filter(Boolean).join(" · ")}</p>
            {e.receipt && <a href={e.receipt} target="_blank" rel="noreferrer" className="mt-0.5 inline-flex items-center gap-1 text-sm underline underline-offset-4"><Paperclip className="size-3.5" />View receipt</a>}</div>
          <p className={`num font-semibold ${e.voided_at ? "text-dim line-through" : e.refund ? "text-good" : ""}`}>{e.refund && "−"}{rm(e.amount)}</p>
          {!e.voided_at && !locked && <div className="-mr-2 flex"><Dialog title="Edit expense" button={<Pencil className="size-4" />} label="Edit expense" className="btn btn-icon">{(close) => <ExpenseForm projectId={projectId} e={e} close={close} />}</Dialog>
            <CancelRecord table="expenses" id={e.id} what={`${en(e.category)}, ${rm(e.amount)}`} label="Cancel this expense" /></div>}
        </li>))}</ul> : <p className="panel px-5 py-10 text-center text-dim">No expenses recorded for this project yet.</p>}
    </section>
  );
}

/* ------------------------------------------------------------------ photos */
export function Photos({ projectId, list }: { projectId: string; list: Media[] }) {
  const { busy, run } = useSave(), [pick, setPick] = useState<Record<string, string>>({}), [left, setLeft] = useState(0);
  const side = (kind: "before" | "after") => list.filter((m) => m.kind === kind && m.src);
  const chosen = (kind: "before" | "after") => side(kind).find((m) => m.id === pick[kind]) ?? side(kind)[0];
  const add = (kind: "before" | "after", files: File[]) => run(async () => {
    const failed: string[] = [];
    setLeft(files.length);
    for (const f of files) {
      try { const path = await upload(f, projectId); try { await ok(createClient().from("media").insert({ project_id: projectId, kind, path })); } catch (e) { await removeFiles([path]); throw e; } }
      catch (e) { console.warn(e); failed.push(f.name); }
      setLeft((n) => n - 1);
    }
    if (failed.length === files.length) throw new Error("The photos failed to upload. Use JPG or PNG and check your internet.");
    if (failed.length) throw new Error(`Photos that failed: ${failed.join(", ")}. The rest are saved; reload the page to see them.`);
  }, "Photos saved");
  const b = chosen("before"), a = chosen("after");
  const strip = (kind: "before" | "after", title: string) => (
    <section><h2 className="mb-3 text-xl font-semibold">{title}</h2>
      <div className="grid grid-cols-3 gap-2">
        {side(kind).map((m) => <div key={m.id} className="relative">
          <button type="button" aria-label={`Choose ${title.toLowerCase()} photo`} aria-pressed={chosen(kind)?.id === m.id} onClick={() => setPick({ ...pick, [kind]: m.id })} className="block aspect-square w-full overflow-hidden rounded-2xl aria-pressed:outline-2 aria-pressed:outline-offset-2 aria-pressed:outline-lamp">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={m.src} alt="" loading="lazy" className="size-full object-cover" /></button>
          <Confirm title="Delete this photo?" text="It will disappear from the project and its posters." label="Delete photo" busy={busy} className="btn btn-icon absolute top-1 right-1 size-9! min-h-0! bg-bg! text-ink!" button={<Trash2 className="size-4" />} action={() => run(async () => { await ok(createClient().from("media").delete().eq("id", m.id)); await removeFiles([m.path]); }, "Photo deleted")} />
        </div>)}
        <label className={`flex aspect-square cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed border-field text-center text-sm text-dim focus-within:outline-2 focus-within:outline-lamp hover:text-ink ${busy ? "pointer-events-none opacity-50" : ""}`}><ImagePlus className="size-5" />{left ? `${left} to go…` : "Add"}
          <input type="file" multiple disabled={busy} accept="image/jpeg,image/png,image/webp" className="sr-only" aria-label={`Add ${title.toLowerCase()} photos`} onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ""; if (f.length) add(kind, f); }} /></label>
      </div>
    </section>
  );
  return <div className="grid gap-8 lg:grid-cols-[1.5fr_1fr]"><div>{b && a ? <Compare before={b.src!} after={a.src!} /> : <p className="panel px-5 py-14 text-center text-dim">Add at least one before photo and one after photo to compare them.</p>}</div><div className="grid content-start gap-7">{strip("before", "Before")}{strip("after", "After")}</div></div>;
}

/* ------------------------------------------------------------------ videos */
export function Videos({ projectId, list }: { projectId: string; list: Media[] }) {
  const { busy, run } = useSave(), file = useRef<HTMLInputElement>(null), form = useRef<HTMLFormElement>(null);
  const insert = (row: { path?: string; url?: string; caption?: string | null }) => ok(createClient().from("media").insert({ project_id: projectId, kind: "video", ...row }));
  return (
    <section>
      <form ref={form} className="panel mb-6 grid items-end gap-3 p-4 sm:grid-cols-[1fr_auto_auto] sm:p-5" onSubmit={(e) => {
        e.preventDefault();
        const url = String(new FormData(e.currentTarget).get("url")).trim();
        run(async () => { if (!/^https:\/\/[^\s/]+\.[^\s]+$/i.test(url)) throw new Error("The link is not valid. It must start with https://"); await insert({ url }); }, "Video added", () => form.current?.reset());
      }}>
        <Field label="Video link"><input name="url" inputMode="url" required placeholder="YouTube, Google Drive, TikTok" className="field" /></Field>
        <button className="btn btn-main min-h-11!" disabled={busy}>Add link</button>
        <button type="button" className="btn min-h-11!" disabled={busy} onClick={() => file.current?.click()}><Upload className="size-4" />{busy ? "Saving…" : "Upload video"}</button>
        <input ref={file} type="file" accept="video/mp4,video/quicktime,video/webm" className="sr-only" tabIndex={-1} aria-label="Video file" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) run(async () => { const path = await upload(f, projectId); try { await insert({ path, caption: f.name.slice(0, 160) }); } catch (x) { await removeFiles([path]); throw x; } }, "Video saved"); }} />
        <p className="text-[13px] text-dim sm:col-span-3">MP4, MOV or WebM files up to 50MB. For longer videos, use a link.</p>
      </form>
      {list.length ? <div className="grid gap-5 sm:grid-cols-2">{list.map((v) => {
        const embed = v.url && videoEmbed(v.url);
        return <div key={v.id} className="panel overflow-hidden">
          {v.src ? <video src={v.src} controls preload="metadata" playsInline className="aspect-video w-full bg-black" /> : embed ? <iframe src={embed} title="Project video" allow="fullscreen; picture-in-picture" loading="lazy" className="aspect-video w-full" /> : <a href={v.url ?? undefined} target="_blank" rel="noreferrer" className="flex aspect-video items-center justify-center gap-2 bg-raised font-semibold"><ExternalLink className="size-4" />Open video</a>}
          <div className="flex items-center gap-2 py-2 pr-2 pl-4"><p className="min-w-0 flex-1 truncate text-sm text-dim">{v.caption ?? v.url}</p><Confirm title="Delete this video?" text="It will be removed from the project." label="Delete video" busy={busy} className="btn btn-icon" button={<Trash2 className="size-4" />} action={() => run(async () => { await ok(createClient().from("media").delete().eq("id", v.id)); await removeFiles([v.path]); }, "Video deleted")} /></div>
        </div>;
      })}</div> : <p className="panel px-5 py-10 text-center text-dim">No videos for this project yet.</p>}
    </section>
  );
}

/* ------------------------------------------------------------------ documents */
export function Documents({ projectId, list }: { projectId: string; list: Doc[] }) {
  const { busy, run } = useSave(), form = useRef<HTMLFormElement>(null);
  return (
    <section>
      <form ref={form} className="panel mb-6 grid items-end gap-3 p-4 sm:grid-cols-[14rem_1fr_auto] sm:p-5" onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget), file = f.get("file") as File;
        run(async () => {
          if (!file?.size) throw new Error("Choose a file first.");
          if (file.type !== "application/pdf" && !file.type.startsWith("image/")) throw new Error("Use a PDF or a photo.");
          const path = await upload(file, projectId);
          try { await ok(createClient().from("documents").insert({ project_id: projectId, kind: String(f.get("kind")), name: file.name.slice(0, 200), path })); } catch (x) { await removeFiles([path]); throw x; }
        }, "Document saved", () => form.current?.reset());
      }}>
        <Field label="Document type"><select name="kind" className="field">{DOCS.map((d) => <option key={d} value={d}>{en(d)}</option>)}</select></Field>
        <Field label="Document file"><input type="file" name="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="field text-sm!" /></Field>
        <button className="btn btn-main min-h-12!" disabled={busy}><Upload className="size-4" />{busy ? "Saving…" : "Save document"}</button>
        <p className="text-[13px] text-dim sm:col-span-3">PDF or photo up to 50MB. Only you can open it.</p>
      </form>
      {list.length ? <ul className="panel divide-y divide-line px-4">{list.map((d) => (
        <li key={d.id} className="flex items-center gap-3 py-3"><FileText className="size-5 shrink-0 text-lamp" />
          <div className="min-w-0 flex-1"><p className="font-medium">{en(d.kind)}</p>{d.src ? <a href={d.src} target="_blank" rel="noreferrer" className="block truncate text-sm text-dim underline underline-offset-4 hover:text-ink">{d.name}</a> : <p className="truncate text-sm text-dim">{d.name}</p>}</div>
          <Confirm title="Delete this document?" text={`${en(d.kind)}: ${d.name}. The file cannot be recovered.`} label="Delete document" busy={busy} className="btn btn-icon" button={<Trash2 className="size-4" />} action={() => run(async () => { await ok(createClient().from("documents").delete().eq("id", d.id)); await removeFiles([d.path]); }, "Document deleted")} />
        </li>))}</ul> : <p className="panel px-5 py-10 text-center text-dim">No documents yet. Keep the agreement and PA here so they are easy to find.</p>}
    </section>
  );
}

/** Puts a project away without losing anything. Only one with no financial record at all can be deleted. */
export function PutAway({ id, name, archived, empty, files }: { id: string; name: string; archived: boolean; empty: boolean; files: (string | null)[] }) {
  const { busy, run } = useSave(), router = useRouter(), set = (at: string | null) => ok(createClient().from("projects").update({ archived_at: at }).eq("id", id).select("id").single());
  return (
    <section><h2 className="mb-2 text-xl font-semibold">{archived ? "Archived project" : "Put this project away"}</h2>
      <p className="mb-4 text-sm text-dim">{archived ? "It is out of the working lists. Its records still count in your profit, Finance and the Excel file." : "Archiving hides it from the working lists and closes its sale page. Its records are kept and still count in your profit."}{!empty && " A project with financial records cannot be deleted."}</p>
      <div className="flex flex-wrap gap-2">
        {archived ? <button type="button" className="btn" disabled={busy} onClick={() => run(() => set(null), "Project restored")}><ArchiveRestore className="size-4" />Restore project</button>
          : <Confirm title="Archive this project?" verb="Archive" text={`${name}. Nothing is deleted, and you can restore it at any time.`} busy={busy} className="btn" button={<><Archive className="size-4" />Archive project</>} action={() => run(() => set(new Date().toISOString()), "Project archived")} />}
        {empty && <Confirm title="Delete this project?" text={`${name}. Its photos, videos and documents will be lost and cannot be recovered. The owner's record is kept.`} busy={busy} className="btn text-bad" button={<><Trash2 className="size-4" />Delete project</>} action={() => run(async () => { await ok(createClient().from("projects").delete().eq("id", id)); await removeFiles(files); router.push("/projek"); }, "Project deleted")} />}
      </div>
    </section>
  );
}
