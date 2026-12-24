"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, FileSpreadsheet, Loader2, Plus, Trash2, TriangleAlert, Upload } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDelete } from "@/components/shared/confirm-delete";
import { Panel } from "@/components/shared/display";
import { FormErrors, MoneyField, readForm, SelectField, SubmitButton, TextField, useFormAction } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { addMarketRecord, deleteMarketImport, importMarket, startMarketImport } from "@/lib/actions/radar";
import { MASTER_CATEGORIES } from "@/lib/constants";
import { formatDate, formatRM } from "@/lib/format";
import { guessMapping, MAX_ROWS } from "@/lib/import";
import { MARKET_FIELDS, mapUnits, marketRows, needsUnit, RADAR_STATES, type MarketSource, type SizeUnit } from "@/lib/market";
import { readSheets, type Loaded } from "@/lib/read-sheets";

const auto = (headers: string[]) => mapUnits(headers, guessMapping(headers, MARKET_FIELDS));

export function MarketImport({ today }: { today: string }) {
  const router = useRouter(), input = useRef<HTMLInputElement>(null);
  const [source, setSource] = useState<MarketSource>("Transaction");
  const [name, setName] = useState("NAPIC Open Transaction Data");
  const [loaded, setLoaded] = useState<Loaded | null>(null), [sheet, setSheet] = useState(0), [mapping, setMapping] = useState<string[]>([]);
  const [unit, setUnit] = useState<SizeUnit | "">(""), [state, setState] = useState(""), [allowed, setAllowed] = useState(false);
  const [reading, setReading] = useState(false), [progress, setProgress] = useState<number | null>(null), [error, setError] = useState(""), [done, setDone] = useState("");
  const busy = progress !== null, full = loaded?.sheets[sheet];
  const current = useMemo(() => full && { ...full, rows: full.rows.slice(0, MAX_ROWS) }, [full]);
  const askUnit = useMemo(() => Boolean(current && needsUnit(current, mapping)), [current, mapping]);
  const rows = useMemo(() => current ? marketRows(current, mapping, { source, source_name: name.trim().slice(0, 160), unit: unit || undefined, state: state || undefined, dated: source === "Asking" ? today : undefined }) : [], [current, mapping, source, name, unit, state, today]);
  const good = rows.flatMap((r) => (r.data ? [r.data] : [])), bad = rows.filter((r) => r.error);
  const why = Object.entries(bad.reduce<Record<string, number>>((o, r) => ({ ...o, [r.error!]: (o[r.error!] ?? 0) + 1 }), {})).sort((a, b) => b[1] - a[1]);

  const pick = async (file?: File) => {
    if (!file) return;
    setReading(true); setError(""); setDone(""); setLoaded(null); setUnit("");
    try { const l = await readSheets(file); setLoaded(l); setSheet(0); setMapping(auto(l.sheets[0].headers)); } catch (e) { setError(e instanceof Error ? e.message : "This file could not be read."); }
    setReading(false);
    if (input.current) input.current.value = "";
  };
  const run = async () => {
    setError(""); setProgress(0);
    let added = 0;
    try {
      const job = await startMarketImport(loaded!.file, name);
      if (!job.ok) throw new Error(job.error);
      for (let i = 0; i < good.length; i += 500) {
        const r = await importMarket(job.data.id, good.slice(i, i + 500));
        if (!r.ok) throw new Error(r.error);
        added += r.data.added; setProgress(Math.round((Math.min(good.length, i + 500) / good.length) * 100));
      }
      setDone(`${added.toLocaleString()} prices added, ${(good.length - added).toLocaleString()} already recorded.`); setLoaded(null); setAllowed(false);
    } catch (e) { setError(`The import stopped. Run it again to continue; nothing will be added twice. (${e instanceof Error && e.message ? e.message : "No connection"})`); }
    setProgress(null); router.refresh();
  };

  return (
    <Panel title="Import a file">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-medium [&>div]:mt-1.5 [&>div]:w-full">What the prices are
          <NativeSelect className="bg-card font-normal" value={source} disabled={busy} onChange={(e) => { const v = e.target.value as MarketSource; setSource(v); setName(v === "Transaction" ? "NAPIC Open Transaction Data" : ""); }}><option value="Transaction">Completed sales (NAPIC)</option><option value="Asking">Portal asking prices</option></NativeSelect>
        </label>
        <label className="text-sm font-medium">Where they come from<Input className="mt-1.5 bg-card font-normal" value={name} maxLength={160} disabled={busy} placeholder="For example, PropertyGuru" onChange={(e) => setName(e.target.value)} /></label>
      </div>
      <div onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (!busy) void pick(e.dataTransfer.files[0]); }} className="mt-4 flex flex-col items-center gap-3 rounded-xl border border-dashed bg-background px-4 py-8 text-center">
        {reading ? <Loader2 className="size-7 animate-spin text-muted-foreground" /> : <FileSpreadsheet className="size-7 text-brand" />}
        <p className="text-sm break-all">{loaded ? <><span className="font-medium">{loaded.file}</span>, {full?.rows.length.toLocaleString()} rows</> : "Drop an Excel or CSV file here, or choose one"}</p>
        <input ref={input} type="file" accept=".xlsx,.csv,.tsv,.json,.txt" className="sr-only" tabIndex={-1} aria-label="Market data file" onChange={(e) => void pick(e.target.files?.[0])} />
        <Button type="button" variant={loaded ? "outline" : "default"} disabled={reading || busy} onClick={() => input.current?.click()}><Upload />{loaded ? "Choose another file" : "Choose file"}</Button>
      </div>
      {done && <p role="status" className="mt-4 flex items-center gap-2 text-sm font-medium"><CheckCircle2 className="size-5 text-brand" />{done}</p>}
      {error && <p role="alert" className="mt-4 flex items-start gap-2 rounded-lg bg-bad-soft px-4 py-3 text-sm text-bad"><TriangleAlert className="mt-0.5 size-4 shrink-0" />{error}</p>}
      {current && <>
        <h3 className="mt-6 mb-3 text-sm font-semibold">Match the columns</h3>
        {loaded!.sheets.length > 1 && <label className="mb-4 block max-w-xs text-sm font-medium [&>div]:mt-1.5 [&>div]:w-full">Sheet<NativeSelect value={sheet} disabled={busy} onChange={(e) => { const i = Number(e.target.value); setSheet(i); setMapping(auto(loaded!.sheets[i].headers)); }}>{loaded!.sheets.map((s, i) => <option key={i} value={i}>{s.name} ({s.rows.length})</option>)}</NativeSelect></label>}
        <ul className="grid gap-x-6 gap-y-3 sm:grid-cols-2 xl:grid-cols-3">
          {current.headers.map((h, i) => {
            const sample = current.rows.find((r) => r[i] != null && String(r[i]).trim())?.[i], label = h || `Column ${i + 1}`;
            return (h || sample !== undefined) && (
              <li key={i} className="grid min-w-0 grid-cols-2 items-center gap-3 text-sm [&>div]:w-full">
                <span className="min-w-0"><span className="block truncate font-medium">{label}</span><span className="block truncate text-xs text-muted-foreground">{sample instanceof Date ? sample.toISOString().slice(0, 10) : String(sample ?? "Empty")}</span></span>
                <NativeSelect aria-label={`${label} goes to`} value={mapping[i] ?? ""} disabled={busy} className={mapping[i] ? "" : "text-muted-foreground"} onChange={(e) => { const v = e.target.value; setMapping(mapping.map((m, j) => (j === i ? v : m === v ? "" : m))); }}><option value="">Leave out</option>{MARKET_FIELDS.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}</NativeSelect>
              </li>
            );
          })}
        </ul>
        {full!.rows.length > MAX_ROWS && <p className="mt-4 text-sm text-warn">Only the first {MAX_ROWS.toLocaleString()} rows are read. Split the file to import the rest.</p>}
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {askUnit && <label className="text-sm font-medium [&>div]:mt-1.5 [&>div]:w-full">Sizes in this file are in<NativeSelect className="bg-card font-normal" value={unit} disabled={busy} onChange={(e) => setUnit(e.target.value as SizeUnit)}><option value="">Choose one</option><option value="sqm">Square metres</option><option value="sqft">Square feet</option></NativeSelect></label>}
          <label className="text-sm font-medium [&>div]:mt-1.5 [&>div]:w-full">If a row does not name its state<NativeSelect className="bg-card font-normal" value={state} disabled={busy} onChange={(e) => setState(e.target.value)}><option value="">Leave it out</option>{RADAR_STATES.map((s) => <option key={s}>{s}</option>)}</NativeSelect></label>
        </div>
        <p className="mt-5 text-sm" data-testid="market-summary"><b>{good.length.toLocaleString()}</b> ready to import{bad.length > 0 && <span className="text-warn">. <b>{bad.length.toLocaleString()}</b> left out</span>}</p>
        {why.length > 0 && <ul className="mt-2 max-h-40 overflow-y-auto text-[13px] text-muted-foreground">{why.slice(0, 30).map(([k, n]) => <li key={k}>{k}: {n.toLocaleString()}</li>)}</ul>}
        {good.length > 0 && <ul className="mt-3 divide-y rounded-lg border">{good.slice(0, 5).map((r) => <li key={r.source_key} className="flex justify-between gap-3 px-3 py-2.5 text-sm"><span className="min-w-0"><span className="block truncate font-medium">{r.scheme ?? r.area ?? "No project name"}</span><span className="block text-[13px] text-muted-foreground">{[r.category, r.area, r.state, r.land_sqft && `land ${Math.round(r.land_sqft).toLocaleString()} sqft`, r.built_up_sqft && `built-up ${Math.round(r.built_up_sqft).toLocaleString()} sqft`, formatDate(r.dated)].filter(Boolean).join(", ")}</span></span><span className="shrink-0 font-semibold tabular-nums">{formatRM(r.price)}</span></li>)}</ul>}
        <label className="mt-5 flex items-start gap-3 text-sm"><Checkbox checked={allowed} disabled={busy} onCheckedChange={(v) => setAllowed(v === true)} className="mt-0.5" /><span>I am allowed to use this data. It was not copied from a portal by a robot.</span></label>
        <Button className="mt-4 bg-brand hover:bg-brand/90" disabled={!good.length || !allowed || busy || name.trim().length < 2 || (askUnit && !unit)} onClick={run}>{busy ? <><Loader2 className="animate-spin" />Importing {progress}%</> : <><Upload />Import {good.length.toLocaleString()} prices</>}</Button>
        {askUnit && !unit && <p className="mt-2 text-[13px] text-warn">Choose the size unit first. The file does not say which one it uses.</p>}
      </>}
    </Panel>
  );
}

export function AddMarketPrice({ today, title = "Add one price", from = {} }: { today: string; title?: string; from?: Partial<Record<"category" | "scheme" | "area" | "state" | "built_up_sqft" | "land_sqft" | "tenure", string>> }) {
  const { pending, errors, run } = useFormAction(), router = useRouter();
  return (
    <Panel title={title}>
      <FormErrors errors={errors}>
        <form noValidate onSubmit={(e) => { e.preventDefault(); const f = e.currentTarget, v = readForm(f); run(() => addMarketRecord({ ...v, source: v.source === "Completed sale" ? "Transaction" : "Asking" }), () => { toast.success("Price added"); for (const n of ["price", "source_url"]) (f.elements.namedItem(n) as HTMLInputElement).value = ""; router.refresh(); }); }}>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <SelectField name="source" label="What it is" options={["Asking price", "Completed sale"]} /><TextField name="source_name" label="Where it comes from" required placeholder="PropertyGuru" /><SelectField name="category" defaultValue={from.category} label="Property type" required placeholder="Choose" options={MASTER_CATEGORIES.filter((c) => !["Agricultural Land", "Other", "Land", "Terrace House", "Commercial Property"].includes(c))} />
            <TextField name="scheme" defaultValue={from.scheme} label="Project or taman" /><TextField name="area" defaultValue={from.area} label="Area" placeholder="Shah Alam" /><SelectField name="state" defaultValue={from.state} label="State" required placeholder="Choose" options={RADAR_STATES} />
            <MoneyField name="price" label="Price" required /><TextField name="built_up_sqft" defaultValue={from.built_up_sqft} label="Built-up size" suffix="sqft" inputMode="decimal" /><TextField name="land_sqft" defaultValue={from.land_sqft} label="Land size" suffix="sqft" inputMode="decimal" />
            <SelectField name="tenure" defaultValue={from.tenure} label="Tenure" placeholder="Unknown" options={["Freehold", "Leasehold"]} /><TextField name="dated" label="Date" required type="date" defaultValue={today} max={today} /><TextField name="source_url" label="Link" placeholder="https://" />
          </div>
          <SubmitButton pending={pending} className="mt-5"><Plus />Add price</SubmitButton>
        </form>
      </FormErrors>
    </Panel>
  );
}

export function DeleteMarketImport({ id, name, added }: { id: string; name: string; added: number }) {
  return <ConfirmDelete title="Delete this data?" description={`The ${added.toLocaleString()} prices from "${name}" will be deleted, and estimates will be worked out again without them.`} action={() => deleteMarketImport(id)} success="Data deleted" trigger={<Button variant="ghost" size="sm" className="text-muted-foreground"><Trash2 />Delete</Button>} />;
}
