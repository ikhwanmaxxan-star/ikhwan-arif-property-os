"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ExternalLink, FileText, ImagePlus, Paperclip, Pencil, Plus, Trash2, Upload } from "lucide-react";
import { CATEGORIES, DOCS, OWNER_PAY, day, readRM, rm, today, videoEmbed } from "@/lib/calc";
import { removeFiles, upload } from "@/lib/files";
import { createClient } from "@/lib/supabase/client";
import type { Doc, Expense, Media } from "@/lib/types";
import { en } from "@/lib/words";
import { Confirm, Dialog, Field, Money, ok, useSave } from "./ui";

/* ------------------------------------------------------------------ expenses */
function ExpenseForm({ projectId, e, close }: { projectId: string; e?: Expense; close: () => void }) {
  const { busy, run } = useSave(), [cat, setCat] = useState(e?.category ?? CATEGORIES[0]);
  return (
    <form className="grid gap-4 sm:grid-cols-2" onSubmit={(ev) => {
      ev.preventDefault();
      const f = new FormData(ev.currentTarget), text = (k: string) => String(f.get(k) ?? "").trim() || null, file = f.get("receipt") as File;
      run(async () => {
        const amount = readRM(text("amount") ?? "");
        if (!amount) throw new Error("The amount is not valid. Example: 1,250.50");
        const receipt = file?.size ? await upload(file, projectId) : null;
        const row = { project_id: projectId, spent_on: text("spent_on"), category: cat, amount, advance: cat === OWNER_PAY && text("advance") === "ya", paid_to: text("paid_to"), notes: text("notes"), ...(receipt ? { receipt_path: receipt } : {}) };
        const db = createClient();
        try { await ok(e ? db.from("expenses").update(row).eq("id", e.id) : db.from("expenses").insert(row)); }
        catch (x) { await removeFiles([receipt]); throw x; }
        if (receipt && e?.receipt_path) await removeFiles([e.receipt_path]);
      }, e ? "Expense updated" : "Expense recorded", close);
    }}>
      <Field label="Amount"><Money name="amount" required autoFocus defaultValue={e?.amount} /></Field>
      <Field label="Date"><input type="date" name="spent_on" required defaultValue={e?.spent_on ?? today()} className="field" /></Field>
      <Field label="Category"><select value={cat} onChange={(ev) => setCat(ev.target.value)} className="field">{CATEGORIES.map((c) => <option key={c} value={c}>{en(c)}</option>)}</select></Field>
      <Field label="Paid to"><input name="paid_to" maxLength={160} defaultValue={e?.paid_to ?? ""} className="field" /></Field>
      {cat === OWNER_PAY && <Field label="This payment" hint="Choose what the agreement says" className="sm:col-span-2"><select name="advance" defaultValue={e && !e.advance ? "tidak" : "ya"} className="field"><option value="ya">Taken off the net price</option><option value="tidak">An extra cost, the net price stays the same</option></select></Field>}
      <Field label="Notes" className="sm:col-span-2"><input name="notes" maxLength={1000} defaultValue={e?.notes ?? ""} className="field" /></Field>
      <Field label="Receipt" hint={e?.receipt_path ? "Choose a new file to replace the current receipt" : "Photo or PDF"} className="sm:col-span-2"><input type="file" name="receipt" accept="image/jpeg,image/png,image/webp,application/pdf" className="field text-sm!" /></Field>
      <button className="btn btn-main sm:col-span-2" disabled={busy}>{busy ? "Saving…" : "Save expense"}</button>
    </form>
  );
}

export function Expenses({ projectId, list, total }: { projectId: string; list: Expense[]; total: number }) {
  const { busy, run } = useSave();
  return (
    <section>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3"><div><p className="text-sm text-dim">Total you have paid out</p><p data-testid="spent" className="figure mt-2 text-4xl">{rm(total)}</p></div>
        <Dialog title="Record expense" button={<><Plus className="size-4" />Record expense</>} className="btn btn-main">{(close) => <ExpenseForm projectId={projectId} close={close} />}</Dialog></div>
      {list.length ? <ul className="panel divide-y divide-line px-4">{list.map((e) => (
        <li key={e.id} className="flex items-center gap-2 py-3">
          <div className="min-w-0 flex-1"><p className="font-medium">{en(e.category)}{e.paid_to && <span className="font-normal text-dim"> · {e.paid_to}</span>}</p><p className="text-sm break-words text-dim">{[day(e.spent_on), e.advance && "Taken off the net price", e.notes].filter(Boolean).join(" · ")}</p>
            {e.receipt && <a href={e.receipt} target="_blank" rel="noreferrer" className="mt-0.5 inline-flex items-center gap-1 text-sm underline underline-offset-4"><Paperclip className="size-3.5" />View receipt</a>}</div>
          <p className="num font-semibold">{rm(e.amount)}</p>
          <div className="-mr-2 flex"><Dialog title="Edit expense" button={<Pencil className="size-4" />} label="Edit expense" className="btn btn-icon">{(close) => <ExpenseForm projectId={projectId} e={e} close={close} />}</Dialog>
            <Confirm title="Delete this expense?" text={`${en(e.category)}, ${rm(e.amount)}. Its receipt will be deleted too.`} label="Delete expense" className="btn btn-icon" busy={busy} button={<Trash2 className="size-4" />} action={() => run(async () => { await ok(createClient().from("expenses").delete().eq("id", e.id)); await removeFiles([e.receipt_path]); }, "Expense deleted")} /></div>
        </li>))}</ul> : <p className="panel px-5 py-10 text-center text-dim">No expenses recorded for this project yet.</p>}
    </section>
  );
}

/* ------------------------------------------------------------------ photos */
/** Drag anywhere on the picture, or use the arrow keys, to move the line between before and after. */
function Compare({ before, after }: { before: string; after: string }) {
  const [x, setX] = useState(50);
  return (
    <div className="relative aspect-[4/3] w-full touch-pan-y overflow-hidden rounded-[20px] bg-panel select-none">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={after} alt="After" draggable={false} className="absolute inset-0 size-full object-cover" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={before} alt="Before" draggable={false} className="absolute inset-0 size-full object-cover" style={{ clipPath: `inset(0 ${100 - x}% 0 0)` }} />
      <span className="absolute bottom-3 left-3 rounded-lg bg-bg px-2.5 py-1 text-sm font-semibold">Before</span><span className="absolute right-3 bottom-3 rounded-lg bg-lamp px-2.5 py-1 text-sm font-semibold text-lampink">After</span>
      <span className="pointer-events-none absolute inset-y-0 w-[3px] -translate-x-1/2 bg-lamp" style={{ left: `${x}%` }}><span className="absolute top-1/2 left-1/2 flex size-10 -translate-1/2 items-center justify-center rounded-full bg-lamp font-bold text-lampink">↔</span></span>
      <input type="range" min={0} max={100} value={x} onChange={(e) => setX(Number(e.target.value))} aria-label="Compare before and after" className="absolute inset-0 size-full cursor-ew-resize opacity-0" />
    </div>
  );
}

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

export function DeleteProject({ id, name, files }: { id: string; name: string; files: (string | null)[] }) {
  const { busy, run } = useSave(), router = useRouter();
  return <Confirm title="Delete this project?" text={`${name}. All of its expenses, receipts, vouchers, photos, videos and documents will be lost and cannot be recovered. The owner's record is kept.`} busy={busy} className="btn text-bad" button={<><Trash2 className="size-4" />Delete project</>} action={() => run(async () => { await ok(createClient().from("projects").delete().eq("id", id)); await removeFiles(files); router.push("/projek"); }, "Project deleted")} />;
}
