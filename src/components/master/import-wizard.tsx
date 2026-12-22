"use client";

import { useDeferredValue, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Download, FileSpreadsheet, Loader2, TriangleAlert, Undo2, Upload } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDelete } from "@/components/shared/confirm-delete";
import { Panel } from "@/components/shared/display";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { importBatch, startImport, undoImport, type BatchResult } from "@/lib/actions/import";
import { formatRM } from "@/lib/format";
import { isTelegramExport } from "@/lib/telegram-export";
import { draftsFromSheet, draftsFromText, guessMapping, IMPORT_FIELDS, MAX_ROWS, parseCsv, sheetFromJson, TEMPLATE, toSheet, type Draft, type Sheet } from "@/lib/import";

type Kind = "CSV" | "Excel" | "JSON" | "Text";
type Loaded = { file: string; kind: Kind; sheets: Sheet[] };
type Done = Omit<BatchResult, "rejected"> & { job: string; skipped: { row: number; reason: string }[] };
const MAX_BYTES = 10 * 1024 * 1024;

async function readFile(file: File): Promise<Loaded> {
  if (file.size > MAX_BYTES) throw new Error("The file is over 10 MB. Split it into smaller files.");
  const ext = file.name.toLowerCase().split(".").pop();
  let sheets: Sheet[], kind: Kind;
  if (ext === "xlsx") {
    kind = "Excel";
    const { default: readXlsx } = await import("read-excel-file/browser");
    const data = await readXlsx(file).catch(() => { throw new Error("This Excel file could not be opened. If it has a password, remove it and save again."); });
    sheets = data.flatMap((s) => toSheet(s.sheet, s.data) ?? []);
  } else if (ext === "json") {
    const text = await file.text();
    let json: unknown = null;
    try { json = JSON.parse(text); } catch { /* sheetFromJson explains what is wrong */ }
    if (isTelegramExport(json)) throw new Error("This is a Telegram Desktop export. Import it under Telegram Sources instead.");
    kind = "JSON"; sheets = [sheetFromJson(file.name, text)];
  }
  else if (ext === "csv" || ext === "tsv" || ext === "txt") { kind = "CSV"; const s = toSheet(file.name, parseCsv(await file.text())); sheets = s ? [s] : []; }
  else throw new Error(ext === "xls" ? "This is an old Excel format. Open it in Excel and save it as .xlsx." : "Choose an Excel (.xlsx), CSV or JSON file.");
  sheets = sheets.filter((s) => s.rows.length);
  if (!sheets.length) throw new Error("No rows were found in this file.");
  return { file: file.name.slice(0, 200), kind, sheets: sheets.sort((a, b) => b.rows.length - a.rows.length) };
}

function downloadTemplate() {
  const url = URL.createObjectURL(new Blob([`\uFEFF${TEMPLATE.join(",")}\r\n`], { type: "text/csv" }));
  Object.assign(document.createElement("a"), { href: url, download: "master-list-template.csv" }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Small enough for one request, however long the listing texts are. */
function batches(drafts: Draft[]) {
  const out: { row: number; review: string; fields: Record<string, string> }[][] = [[]];
  let size = 0;
  for (const d of drafts) {
    const item = { row: d.row, review: d.review.join("\n").slice(0, 2000), fields: d.fields };
    const n = JSON.stringify(item).length;
    if (out.at(-1)!.length >= 200 || (size + n > 250_000 && size)) { out.push([]); size = 0; }
    out.at(-1)!.push(item); size += n;
  }
  return out;
}

export function ImportWizard({ sources }: { sources: string[] }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState("file");
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [sheet, setSheet] = useState(0);
  const [mapping, setMapping] = useState<string[]>([]);
  const [text, setText] = useState("");
  const [source, setSource] = useState("");
  const [txn, setTxn] = useState("");
  const [allowed, setAllowed] = useState(false);
  const [reading, setReading] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [error, setError] = useState("");

  const laterText = useDeferredValue(text), laterSource = useDeferredValue(source);
  const current = loaded?.sheets[sheet];
  const drafts = useMemo(() => {
    const d = { source_channel: laterSource.trim().slice(0, 160) || undefined, transaction_type: txn || undefined };
    return tab === "text" ? (laterText.trim() ? draftsFromText(laterText, d) : []) : current ? draftsFromSheet(current, mapping, d) : [];
  }, [tab, laterText, laterSource, txn, current, mapping]);
  const ready = drafts.filter((d) => !d.error);
  const bad = drafts.filter((d) => d.error);
  const unsure = ready.filter((d) => d.review.length).length;
  const busy = progress !== null;

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setReading(true); setError(""); setDone(null); setLoaded(null);
    try {
      const l = await readFile(file);
      setLoaded(l); setSheet(0); setMapping(guessMapping(l.sheets[0].headers));
    } catch (e) { setError(e instanceof Error ? e.message : "This file could not be read."); }
    setReading(false);
    if (input.current) input.current.value = "";
  };

  const run = async () => {
    setError(""); setProgress(0);
    const total: Done = { job: "", added: 0, updated: 0, repeated: 0, skipped: bad.map((d) => ({ row: d.row, reason: d.error! })) };
    try {
      const job = await startImport({ file_name: tab === "text" ? "Pasted text" : loaded!.file, kind: tab === "text" ? "Text" : loaded!.kind, source_channel: source.trim().slice(0, 160) || null });
      if (!job.ok) throw new Error(job.error);
      total.job = job.data.id;
      const parts = batches(ready);
      for (const [i, part] of parts.entries()) {
        const r = await importBatch(total.job, part, i === parts.length - 1);
        if (!r.ok) throw new Error(r.error);
        total.added += r.data.added; total.updated += r.data.updated; total.repeated += r.data.repeated; total.skipped.push(...r.data.rejected);
        setProgress(Math.round(((i + 1) / parts.length) * 100));
      }
      setDone(total); setLoaded(null); setText(""); setAllowed(false);
      toast.success("Import finished");
    } catch (e) {
      setError(`The import stopped after ${(total.added + total.updated + total.repeated).toLocaleString()} listings. Run it again to continue; nothing will be added twice. (${e instanceof Error && e.message ? e.message : "No connection"})`);
    }
    setProgress(null);
    router.refresh();
  };

  return (
    <div className="space-y-5">
      {done && (
        <Panel>
          <p role="status" className="flex items-center gap-2 font-semibold"><CheckCircle2 className="size-5 text-brand" />{done.added.toLocaleString()} added, {done.updated.toLocaleString()} prices updated, {done.repeated.toLocaleString()} already in your list</p>
          {done.skipped.length > 0 && (
            <details className="mt-3 text-sm"><summary className="cursor-pointer text-warn">{done.skipped.length.toLocaleString()} rows were not imported</summary>
              <ul className="mt-2 max-h-48 space-y-1 overflow-y-auto text-muted-foreground">{done.skipped.slice(0, 500).map((s) => <li key={s.row}>Row {s.row}: {s.reason}</li>)}</ul></details>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            <Button asChild><Link href={`/master?import=${done.job}`}>View these listings</Link></Button>
            <Button asChild variant="outline"><Link href="/master?tab=review">Check unclear ones</Link></Button>
          </div>
        </Panel>
      )}
      <Panel title="1. Add your listings">
        <Tabs value={tab} onValueChange={(v) => { setTab(v); setError(""); }}>
          <TabsList><TabsTrigger value="file" disabled={busy}>Excel, CSV or JSON</TabsTrigger><TabsTrigger value="text" disabled={busy}>Paste messages</TabsTrigger></TabsList>
          <TabsContent value="file" className="pt-4">
            <div onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (!busy) void pick(e.dataTransfer.files[0]); }} className="flex flex-col items-center gap-3 rounded-xl border border-dashed bg-background px-4 py-8 text-center">
              {reading ? <Loader2 className="size-7 animate-spin text-muted-foreground" /> : <FileSpreadsheet className="size-7 text-brand" />}
              <p className="text-sm break-all">{loaded ? <><span className="font-medium">{loaded.file}</span>, {current?.rows.length.toLocaleString()} rows</> : "Drop a file here, or choose one"}</p>
              <input ref={input} type="file" accept=".xlsx,.csv,.tsv,.json,.txt,.xls" className="sr-only" tabIndex={-1} aria-label="Listing file" onChange={(e) => void pick(e.target.files?.[0])} />
              <div className="flex flex-wrap justify-center gap-2">
                <Button type="button" variant={loaded ? "outline" : "default"} disabled={reading || busy} onClick={() => input.current?.click()}><Upload />{loaded ? "Choose another file" : "Choose file"}</Button>
                <Button type="button" variant="ghost" onClick={downloadTemplate}><Download />Blank template</Button>
              </div>
            </div>
          </TabsContent>
          <TabsContent value="text" className="pt-4">
            <Textarea aria-label="Messages" rows={10} value={text} disabled={busy} onChange={(e) => setText(e.target.value)} className="max-h-96 bg-card" placeholder={"DS Terrace Kajang, 22x70, FH, 4R3B\nRM650K nego, COA welcome\n-----\nCondo Wangsa Maju 3R2B\nRM480K, 1050 sqft"} />
            <p className="mt-2 text-[13px] text-muted-foreground">Put a line of dashes (-----) between listings. Messages copied together from Telegram on a computer are separated by themselves.</p>
          </TabsContent>
        </Tabs>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-medium">Telegram channel or source
            <Input className="mt-1.5 bg-card font-normal" list="import-sources" value={source} maxLength={160} disabled={busy} onChange={(e) => setSource(e.target.value)} placeholder="Used where the listing does not name one" />
            <datalist id="import-sources">{sources.map((s) => <option key={s} value={s} />)}</datalist>
          </label>
          <label className="text-sm font-medium [&>div]:mt-1.5 [&>div]:w-full">If a listing does not say sale or rent
            <NativeSelect className="bg-card font-normal" value={txn} disabled={busy} onChange={(e) => setTxn(e.target.value)}><option value="">Leave it out</option><option>For Sale</option><option>For Rent</option></NativeSelect>
          </label>
        </div>
      </Panel>

      {error && <p role="alert" className="flex items-start gap-2 rounded-lg bg-bad-soft px-4 py-3 text-sm text-bad"><TriangleAlert className="mt-0.5 size-4 shrink-0" />{error}</p>}

      {tab === "file" && current && (
        <Panel title="2. Match the columns">
          {loaded!.sheets.length > 1 && (
            <label className="mb-4 block max-w-xs text-sm font-medium [&>div]:mt-1.5 [&>div]:w-full">Sheet
              <NativeSelect value={sheet} disabled={busy} onChange={(e) => { const i = Number(e.target.value); setSheet(i); setMapping(guessMapping(loaded!.sheets[i].headers)); }}>{loaded!.sheets.map((s, i) => <option key={i} value={i}>{s.name} ({s.rows.length})</option>)}</NativeSelect>
            </label>
          )}
          <ul className="grid gap-x-6 gap-y-3 sm:grid-cols-2 xl:grid-cols-3">
            {current.headers.map((h, i) => {
              const sample = current.rows.find((r) => r[i] !== null && r[i] !== undefined && String(r[i]).trim())?.[i];
              if (!h && sample === undefined) return null;
              return (
                <li key={i} className="grid min-w-0 grid-cols-2 items-center gap-3 text-sm [&>div]:w-full">
                  <span className="min-w-0"><span className="block truncate font-medium">{h || `Column ${i + 1}`}</span><span className="block truncate text-xs text-muted-foreground">{sample instanceof Date ? sample.toISOString().slice(0, 10) : String(sample ?? "Empty")}</span></span>
                  <NativeSelect aria-label={`${h || `Column ${i + 1}`} goes to`} value={mapping[i] ?? ""} disabled={busy} className={mapping[i] ? "" : "text-muted-foreground"}
                    onChange={(e) => { const v = e.target.value; setMapping(mapping.map((m, j) => (j === i ? v : m === v ? "" : m))); }}>
                    <option value="">Leave out</option>{IMPORT_FIELDS.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
                  </NativeSelect>
                </li>
              );
            })}
          </ul>
          {current.rows.length > MAX_ROWS && <p className="mt-4 text-sm text-warn">Only the first {MAX_ROWS.toLocaleString()} rows are read. Split the file to import the rest.</p>}
        </Panel>
      )}

      {drafts.length > 0 && (
        <Panel title={tab === "file" ? "3. Check and import" : "2. Check and import"}>
          <p className="text-sm" data-testid="import-summary"><b>{ready.length.toLocaleString()}</b> ready to import{unsure > 0 && <>, <b>{unsure.toLocaleString()}</b> of them with something to check later</>}{bad.length > 0 && <span className="text-warn">. <b>{bad.length.toLocaleString()}</b> will be left out</span>}</p>
          <ul className="mt-4 max-h-[28rem] divide-y overflow-y-auto rounded-lg border">
            {[...bad.slice(0, 50), ...ready.slice(0, 50)].map((d) => (
              <li key={d.row} className="flex items-start justify-between gap-3 px-3 py-2.5 text-sm">
                <div className="min-w-0">
                  <p className="truncate font-medium">{d.fields.title ?? "No name"}</p>
                  <p className="text-[13px] text-muted-foreground">{[d.fields.category, d.fields.area ?? d.fields.city, d.fields.state, d.fields.bedrooms && `${d.fields.bedrooms} bed`, d.fields.built_up_sqft && `${Number(d.fields.built_up_sqft).toLocaleString()} sqft`].filter(Boolean).join(" · ")}</p>
                  {d.error ? <p className="text-[13px] text-destructive">Row {d.row} left out: {d.error}</p> : d.review.length > 0 && <p className="text-[13px] break-words text-warn">{d.review.join(" ")}</p>}
                </div>
                <p className="shrink-0 text-right font-semibold tabular-nums">{d.fields.asking_price && formatRM(Number(d.fields.asking_price))}{d.fields.rental_price && <span className="block">{formatRM(Number(d.fields.rental_price))}/month</span>}</p>
              </li>
            ))}
          </ul>
          {drafts.length > Math.min(bad.length, 50) + Math.min(ready.length, 50) && <p className="mt-2 text-[13px] text-muted-foreground">Showing the first {Math.min(bad.length, 50) + Math.min(ready.length, 50)} of {drafts.length.toLocaleString()}.</p>}
          <label className="mt-5 flex items-start gap-3 text-sm"><Checkbox checked={allowed} disabled={busy} onCheckedChange={(v) => setAllowed(v === true)} className="mt-0.5" /><span>I am allowed to keep these listings. They came from me, or from agents and channels that agreed.</span></label>
          <Button className="mt-4 bg-brand hover:bg-brand/90" disabled={!ready.length || !allowed || busy} onClick={run}>{busy ? <><Loader2 className="animate-spin" />Importing {progress}%</> : <><Upload />Import {ready.length.toLocaleString()} {ready.length === 1 ? "listing" : "listings"}</>}</Button>
        </Panel>
      )}
    </div>
  );
}

export function UndoImport({ id, name, added }: { id: string; name: string; added: number }) {
  return (
    <ConfirmDelete title="Undo this import?" confirmLabel="Undo import" success="Import undone" action={() => undoImport(id)}
      description={`The ${added.toLocaleString()} listings added by "${name}" will be deleted, including any notes and changes you made to them. Price updates to older listings stay.`}
      trigger={<Button variant="ghost" size="sm" className="text-muted-foreground"><Undo2 />Undo</Button>} />
  );
}
