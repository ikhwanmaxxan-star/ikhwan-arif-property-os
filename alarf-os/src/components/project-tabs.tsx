"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ExternalLink, FileText, ImagePlus, Paperclip, Pencil, Plus, Trash2, Upload } from "lucide-react";
import { CATEGORIES, DOCS, OWNER_PAY, day, readRM, rm, today, videoEmbed } from "@/lib/calc";
import { removeFiles, upload } from "@/lib/files";
import { createClient } from "@/lib/supabase/client";
import type { Doc, Expense, Media } from "@/lib/types";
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
        if (!amount) throw new Error("Jumlah tak sah. Contoh: 1,250.50");
        const receipt = file?.size ? await upload(file, projectId) : null;
        const row = { project_id: projectId, spent_on: text("spent_on"), category: cat, amount, advance: cat === OWNER_PAY && text("advance") === "ya", paid_to: text("paid_to"), notes: text("notes"), ...(receipt ? { receipt_path: receipt } : {}) };
        const db = createClient();
        try { await ok(e ? db.from("expenses").update(row).eq("id", e.id) : db.from("expenses").insert(row)); }
        catch (x) { await removeFiles([receipt]); throw x; }
        if (receipt && e?.receipt_path) await removeFiles([e.receipt_path]);
      }, e ? "Belanja dikemas kini" : "Belanja direkod", close);
    }}>
      <Field label="Jumlah"><Money name="amount" required autoFocus defaultValue={e?.amount} /></Field>
      <Field label="Tarikh"><input type="date" name="spent_on" required defaultValue={e?.spent_on ?? today()} className="field" /></Field>
      <Field label="Kategori"><select value={cat} onChange={(ev) => setCat(ev.target.value)} className="field">{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
      <Field label="Dibayar kepada"><input name="paid_to" maxLength={160} defaultValue={e?.paid_to ?? ""} className="field" /></Field>
      {cat === OWNER_PAY && <Field label="Bayaran ini" hint="Pilih ikut apa yang tertulis dalam agreement" className="sm:col-span-2"><select name="advance" defaultValue={e && !e.advance ? "tidak" : "ya"} className="field"><option value="ya">Ditolak daripada harga bersih</option><option value="tidak">Kos tambahan, harga bersih tak berubah</option></select></Field>}
      <Field label="Nota" className="sm:col-span-2"><input name="notes" maxLength={1000} defaultValue={e?.notes ?? ""} className="field" /></Field>
      <Field label="Resit" hint={e?.receipt_path ? "Pilih fail baru untuk ganti resit sekarang" : "Gambar atau PDF"} className="sm:col-span-2"><input type="file" name="receipt" accept="image/jpeg,image/png,image/webp,application/pdf" className="field text-sm!" /></Field>
      <button className="btn btn-main sm:col-span-2" disabled={busy}>{busy ? "Menyimpan…" : "Simpan belanja"}</button>
    </form>
  );
}

export function Expenses({ projectId, list, total }: { projectId: string; list: Expense[]; total: number }) {
  const { busy, run } = useSave();
  return (
    <section>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3"><div><p className="text-sm text-dim">Jumlah duit kau keluar</p><p data-testid="spent" className="figure mt-2 text-4xl">{rm(total)}</p></div>
        <Dialog title="Rekod belanja" button={<><Plus className="size-4" />Rekod belanja</>} className="btn btn-main">{(close) => <ExpenseForm projectId={projectId} close={close} />}</Dialog></div>
      {list.length ? <ul className="panel divide-y divide-line px-4">{list.map((e) => (
        <li key={e.id} className="flex items-center gap-2 py-3">
          <div className="min-w-0 flex-1"><p className="font-medium">{e.category}{e.paid_to && <span className="font-normal text-dim"> · {e.paid_to}</span>}</p><p className="text-sm break-words text-dim">{[day(e.spent_on), e.advance && "Ditolak daripada harga bersih", e.notes].filter(Boolean).join(" · ")}</p>
            {e.receipt && <a href={e.receipt} target="_blank" rel="noreferrer" className="mt-0.5 inline-flex items-center gap-1 text-sm underline underline-offset-4"><Paperclip className="size-3.5" />Lihat resit</a>}</div>
          <p className="num font-semibold">{rm(e.amount)}</p>
          <div className="-mr-2 flex"><Dialog title="Edit belanja" button={<Pencil className="size-4" />} label="Edit belanja" className="btn btn-icon">{(close) => <ExpenseForm projectId={projectId} e={e} close={close} />}</Dialog>
            <Confirm title="Padam belanja ini?" text={`${e.category}, ${rm(e.amount)}. Resitnya juga akan dipadam.`} label="Padam belanja" className="btn btn-icon" busy={busy} button={<Trash2 className="size-4" />} action={() => run(async () => { await ok(createClient().from("expenses").delete().eq("id", e.id)); await removeFiles([e.receipt_path]); }, "Belanja dipadam")} /></div>
        </li>))}</ul> : <p className="panel px-5 py-10 text-center text-dim">Belum ada belanja direkod untuk projek ini.</p>}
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
      <img src={after} alt="Selepas" draggable={false} className="absolute inset-0 size-full object-cover" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={before} alt="Sebelum" draggable={false} className="absolute inset-0 size-full object-cover" style={{ clipPath: `inset(0 ${100 - x}% 0 0)` }} />
      <span className="absolute bottom-3 left-3 rounded-lg bg-bg px-2.5 py-1 text-sm font-semibold">Sebelum</span><span className="absolute right-3 bottom-3 rounded-lg bg-lamp px-2.5 py-1 text-sm font-semibold text-lampink">Selepas</span>
      <span className="pointer-events-none absolute inset-y-0 w-[3px] -translate-x-1/2 bg-lamp" style={{ left: `${x}%` }}><span className="absolute top-1/2 left-1/2 flex size-10 -translate-1/2 items-center justify-center rounded-full bg-lamp font-bold text-lampink">↔</span></span>
      <input type="range" min={0} max={100} value={x} onChange={(e) => setX(Number(e.target.value))} aria-label="Banding sebelum dan selepas" className="absolute inset-0 size-full cursor-ew-resize opacity-0" />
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
    if (failed.length === files.length) throw new Error("Gambar gagal dimuat naik. Guna JPG atau PNG dan semak internet.");
    if (failed.length) throw new Error(`${failed.length} gambar gagal: ${failed.join(", ")}. Yang lain dah disimpan; muat semula halaman untuk lihat.`);
  }, "Gambar disimpan");
  const b = chosen("before"), a = chosen("after");
  const strip = (kind: "before" | "after", title: string) => (
    <section><h2 className="mb-3 text-xl font-semibold">{title}</h2>
      <div className="grid grid-cols-3 gap-2">
        {side(kind).map((m) => <div key={m.id} className="relative">
          <button type="button" aria-label={`Pilih gambar ${title.toLowerCase()}`} aria-pressed={chosen(kind)?.id === m.id} onClick={() => setPick({ ...pick, [kind]: m.id })} className="block aspect-square w-full overflow-hidden rounded-2xl aria-pressed:outline-2 aria-pressed:outline-offset-2 aria-pressed:outline-lamp">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={m.src} alt="" loading="lazy" className="size-full object-cover" /></button>
          <Confirm title="Padam gambar ini?" text="Gambar ini akan hilang daripada projek dan poster." label="Padam gambar" busy={busy} className="btn btn-icon absolute top-1 right-1 size-9! min-h-0! bg-bg! text-ink!" button={<Trash2 className="size-4" />} action={() => run(async () => { await ok(createClient().from("media").delete().eq("id", m.id)); await removeFiles([m.path]); }, "Gambar dipadam")} />
        </div>)}
        <label className={`flex aspect-square cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed border-field text-center text-sm text-dim focus-within:outline-2 focus-within:outline-lamp hover:text-ink ${busy ? "pointer-events-none opacity-50" : ""}`}><ImagePlus className="size-5" />{left ? `${left} lagi…` : "Tambah"}
          <input type="file" multiple disabled={busy} accept="image/jpeg,image/png,image/webp" className="sr-only" aria-label={`Tambah gambar ${title.toLowerCase()}`} onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ""; if (f.length) add(kind, f); }} /></label>
      </div>
    </section>
  );
  return <div className="grid gap-8 lg:grid-cols-[1.5fr_1fr]"><div>{b && a ? <Compare before={b.src!} after={a.src!} /> : <p className="panel px-5 py-14 text-center text-dim">Tambah sekurang-kurangnya satu gambar sebelum dan satu gambar selepas untuk banding.</p>}</div><div className="grid content-start gap-7">{strip("before", "Sebelum")}{strip("after", "Selepas")}</div></div>;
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
        run(async () => { if (!/^https:\/\/[^\s/]+\.[^\s]+$/i.test(url)) throw new Error("Link tak sah. Ia perlu bermula dengan https://"); await insert({ url }); }, "Video ditambah", () => form.current?.reset());
      }}>
        <Field label="Link video"><input name="url" inputMode="url" required placeholder="YouTube, Google Drive, TikTok" className="field" /></Field>
        <button className="btn btn-main min-h-11!" disabled={busy}>Tambah link</button>
        <button type="button" className="btn min-h-11!" disabled={busy} onClick={() => file.current?.click()}><Upload className="size-4" />{busy ? "Sedang simpan…" : "Muat naik video"}</button>
        <input ref={file} type="file" accept="video/mp4,video/quicktime,video/webm" className="sr-only" tabIndex={-1} aria-label="Fail video" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) run(async () => { const path = await upload(f, projectId); try { await insert({ path, caption: f.name.slice(0, 160) }); } catch (x) { await removeFiles([path]); throw x; } }, "Video disimpan"); }} />
        <p className="text-[13px] text-dim sm:col-span-3">Fail MP4, MOV atau WebM sehingga 50MB. Untuk video lebih panjang, guna link.</p>
      </form>
      {list.length ? <div className="grid gap-5 sm:grid-cols-2">{list.map((v) => {
        const embed = v.url && videoEmbed(v.url);
        return <div key={v.id} className="panel overflow-hidden">
          {v.src ? <video src={v.src} controls preload="metadata" playsInline className="aspect-video w-full bg-black" /> : embed ? <iframe src={embed} title="Video projek" allow="fullscreen; picture-in-picture" loading="lazy" className="aspect-video w-full" /> : <a href={v.url ?? undefined} target="_blank" rel="noreferrer" className="flex aspect-video items-center justify-center gap-2 bg-raised font-semibold"><ExternalLink className="size-4" />Buka video</a>}
          <div className="flex items-center gap-2 py-2 pr-2 pl-4"><p className="min-w-0 flex-1 truncate text-sm text-dim">{v.caption ?? v.url}</p><Confirm title="Padam video ini?" text="Video ini akan dibuang daripada projek." label="Padam video" busy={busy} className="btn btn-icon" button={<Trash2 className="size-4" />} action={() => run(async () => { await ok(createClient().from("media").delete().eq("id", v.id)); await removeFiles([v.path]); }, "Video dipadam")} /></div>
        </div>;
      })}</div> : <p className="panel px-5 py-10 text-center text-dim">Belum ada video untuk projek ini.</p>}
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
          if (!file?.size) throw new Error("Pilih fail dulu.");
          if (file.type !== "application/pdf" && !file.type.startsWith("image/")) throw new Error("Guna fail PDF atau gambar.");
          const path = await upload(file, projectId);
          try { await ok(createClient().from("documents").insert({ project_id: projectId, kind: String(f.get("kind")), name: file.name.slice(0, 200), path })); } catch (x) { await removeFiles([path]); throw x; }
        }, "Dokumen disimpan", () => form.current?.reset());
      }}>
        <Field label="Jenis dokumen"><select name="kind" className="field">{DOCS.map((d) => <option key={d}>{d}</option>)}</select></Field>
        <Field label="Fail dokumen"><input type="file" name="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="field text-sm!" /></Field>
        <button className="btn btn-main min-h-12!" disabled={busy}><Upload className="size-4" />{busy ? "Sedang simpan…" : "Simpan dokumen"}</button>
        <p className="text-[13px] text-dim sm:col-span-3">PDF atau gambar sehingga 50MB. Hanya kau yang boleh buka.</p>
      </form>
      {list.length ? <ul className="panel divide-y divide-line px-4">{list.map((d) => (
        <li key={d.id} className="flex items-center gap-3 py-3"><FileText className="size-5 shrink-0 text-lamp" />
          <div className="min-w-0 flex-1"><p className="font-medium">{d.kind}</p>{d.src ? <a href={d.src} target="_blank" rel="noreferrer" className="block truncate text-sm text-dim underline underline-offset-4 hover:text-ink">{d.name}</a> : <p className="truncate text-sm text-dim">{d.name}</p>}</div>
          <Confirm title="Padam dokumen ini?" text={`${d.kind}: ${d.name}. Fail ini tak boleh dipulihkan.`} label="Padam dokumen" busy={busy} className="btn btn-icon" button={<Trash2 className="size-4" />} action={() => run(async () => { await ok(createClient().from("documents").delete().eq("id", d.id)); await removeFiles([d.path]); }, "Dokumen dipadam")} />
        </li>))}</ul> : <p className="panel px-5 py-10 text-center text-dim">Belum ada dokumen. Simpan agreement dan PA di sini supaya senang dicari.</p>}
    </section>
  );
}

export function DeleteProject({ id, name, files }: { id: string; name: string; files: (string | null)[] }) {
  const { busy, run } = useSave(), router = useRouter();
  return <Confirm title="Padam projek ini?" text={`${name}. Semua belanja, resit, voucher, gambar, video dan dokumen projek ini akan hilang dan tak boleh dipulihkan. Rekod owner kekal.`} busy={busy} className="btn text-bad" button={<><Trash2 className="size-4" />Padam projek</>} action={() => run(async () => { await ok(createClient().from("projects").delete().eq("id", id)); await removeFiles(files); router.push("/projek"); }, "Projek dipadam")} />;
}
