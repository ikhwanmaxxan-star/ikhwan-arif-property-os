"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Download, FileJson2, Loader2, Search, TriangleAlert, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { matchAll } from "@/components/deals/refresher";
import { ConfirmDelete } from "@/components/shared/confirm-delete";
import { Panel } from "@/components/shared/display";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { finishTelegramImport, importTelegramBatch, removeTelegramSource, startTelegramImport, type TelegramBatch } from "@/lib/actions/telegram-import";
import { reqText } from "@/lib/buyer";
import { addDays, formatDate, formatRM, isoDay } from "@/lib/format";
import { mergeChats, readChat, readExport, type ExportChat, type ReadChat, type Skipped } from "@/lib/telegram-export";

const MAX_MB = 300;
const n = (x: number) => x.toLocaleString();
const some = (x: number, word: string) => `${n(x)} ${word}${x === 1 ? "" : "s"}`;
/** Brings a new part of the page into view. */
const reveal = (el: HTMLElement | null) => el?.scrollIntoView({ block: "center" });
const sum = (rs: ReadChat[], f: (r: ReadChat) => number) => rs.reduce((a, r) => a + f(r), 0);
const pause = () => new Promise<void>((r) => setTimeout(r, 0));
const RANGES = [["90", "Last 3 months"], ["30", "Last month"], ["180", "Last 6 months"], ["365", "Last year"], ["", "Everything"], ["own", "Choose dates"]] as const;

/** Small enough for one request, however long the messages are. */
function batches(r: ReadChat): TelegramBatch[] {
  const out: TelegramBatch[] = [{ rows: [], wanted: [] }];
  let size = 0;
  const add = (key: "rows" | "wanted", item: unknown) => {
    const len = JSON.stringify(item).length, b = out.at(-1)!;
    if (b.rows.length + b.wanted.length >= 100 || (size + len > 250_000 && size)) { out.push({ rows: [], wanted: [] }); size = 0; }
    (out.at(-1)![key] as unknown[]).push(item); size += len;
  };
  for (const d of r.listings) add("rows", { row: d.row, review: d.review.join("\n").slice(0, 2000), fields: d.fields });
  for (const w of r.wanted) add("wanted", { source_key: w.key, message: w.message, criteria: w.criteria, agent_phone: w.phone ? w.phone.slice(0, 30) : null, source_channel: r.chat.name, source_url: w.url, posted_on: w.day || null });
  return out.filter((b) => b.rows.length + b.wanted.length);
}
function saveReport(rows: Skipped[]) {
  const cell = (v: string | number) => { const s = String(v); return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`; };
  const csv = [["Channel", "Message", "Date", "Link", "Reason"], ...rows.map((r) => [r.channel, r.message, r.date, r.url, r.reason])].map((r) => r.map(cell).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\ufeff", csv], { type: "text/csv" })), a = document.createElement("a");
  a.href = url; a.download = "messages-not-saved.csv"; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const Figure = ({ label, value, note }: { label: string; value: number; note?: string }) => <div className="rounded-lg border bg-background p-4"><dt className="text-[13px] text-muted-foreground">{label}</dt><dd className="mt-1 text-2xl font-bold tabular-nums">{n(value)}</dd>{note && <dd className="mt-0.5 text-xs text-muted-foreground">{note}</dd>}</div>;
const Bar = ({ value, label }: { value: number; label: string }) => <div className="mt-4"><p role="status" className="mb-2 text-sm">{label}</p><div role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-brand transition-[width]" style={{ width: `${value}%` }} /></div></div>;

type Done = { status: "Done" | "Cancelled"; messages: number; added: number; updated: number; repeated: number; wanted: number; irrelevant: number; forwarded: number; failed: Skipped[]; found: number | null };

export function TelegramExport({ usernames }: { usernames: Record<string, string> }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null), stop = useRef(false);
  const [chats, setChats] = useState<ExportChat[]>([]);
  const [files, setFiles] = useState<string[]>([]);
  const [hidden, setHidden] = useState(0);
  const [picked, setPicked] = useState<number[]>([]);
  const [find, setFind] = useState("");
  const [range, setRange] = useState("90");
  const [from, setFrom] = useState(""), [to, setTo] = useState("");
  const [forwarded, setForwarded] = useState(false);
  const [read, setRead] = useState<ReadChat[] | null>(null);
  const [allowed, setAllowed] = useState(false);
  const [busy, setBusy] = useState<{ step: "open" | "read" | "save" | "match"; pct: number; label: string } | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [error, setError] = useState("");

  const reset = () => { setRead(null); setAllowed(false); };
  async function open(list: FileList | null | undefined) {
    if (!list?.length || busy) return;
    setError(""); setDone(null); reset();
    let all = chats, more = hidden;
    const names = [...files], problems: string[] = [], fresh: number[] = [];
    for (const f of list) {
      setBusy({ step: "open", pct: 0, label: `Opening ${f.name}` });
      await pause();
      try {
        if (f.size > MAX_MB * 1024 * 1024) throw new Error(`over ${MAX_MB} MB. Export one channel at a time, or a shorter period.`);
        let json: unknown;
        try { json = JSON.parse(await f.text()); } catch { throw new Error("not a complete JSON file. Choose JSON, not HTML, when you export."); }
        const r = readExport(json);
        if (!r.chats.length) throw new Error("no channel or group in this file.");
        all = mergeChats(all, r.chats); more += r.hidden; names.push(f.name); fresh.push(...r.chats.map((c) => c.id));
      } catch (e) { problems.push(`${f.name}: ${e instanceof Error ? e.message : "could not be read"}`); }
    }
    setChats(all); setHidden(more); setFiles(names); setBusy(null); setError(problems.join("\n"));
    // One channel exported by itself was chosen already
    if (all.length === 1) setPicked([all[0].id]); else setPicked((p) => p.filter((id) => all.some((c) => c.id === id)));
    if (input.current) input.current.value = "";
  }
  async function check() {
    setError(""); setDone(null); reset(); stop.current = false;
    const mine = chats.filter((c) => picked.includes(c.id)), total = mine.reduce((a, c) => a + c.messages.length, 0) || 1;
    const o = { forwarded, usernames, from: range === "own" ? from || undefined : range ? addDays(isoDay(), -Number(range)) : undefined, to: range === "own" ? to || undefined : undefined };
    const out: ReadChat[] = [];
    let before = 0;
    for (const c of mine) {
      const r = await readChat(c, o, async (i) => { setBusy({ step: "read", pct: Math.round(((before + i) / total) * 100), label: `Reading ${c.name}: ${n(before + i)} of ${n(total)} messages` }); await pause(); return !stop.current; });
      if (!r) { setBusy(null); return; }
      out.push(r); before += c.messages.length;
    }
    setRead(out); setBusy(null);
  }
  async function save() {
    if (!read) return;
    setError(""); stop.current = false;
    const t: Done = { status: "Done", messages: 0, added: 0, updated: 0, repeated: 0, wanted: 0, irrelevant: 0, forwarded: 0, failed: [], found: null };
    const work = read.map((r) => ({ r, parts: batches(r) })), total = work.reduce((a, w) => a + w.parts.length, 0) || 1;
    let at = 0;
    try {
      for (const { r, parts } of work) {
        if (stop.current) break;
        const failed = [...r.failed];
        let job = "";
        if (parts.length) { const s = await startTelegramImport(r.chat.name); if (!s.ok) throw new Error(s.error); job = s.data.id; }
        for (const part of parts) {
          if (stop.current) break;
          setBusy({ step: "save", pct: Math.round((at / total) * 100), label: `Saving ${r.chat.name}: ${n(t.added)} listings and ${n(t.wanted)} WTB posts added` });
          const s = await importTelegramBatch(job, part);
          if (!s.ok) throw new Error(s.error);
          t.added += s.data.added; t.updated += s.data.updated; t.repeated += s.data.repeated; t.wanted += s.data.wanted; at++;
          for (const x of s.data.rejected) { const d = r.listings.find((l) => l.row === x.row); failed.push({ channel: r.chat.name, message: x.row, date: d?.fields.posted_on ?? "", url: d?.fields.source_url ?? "", reason: x.reason }); }
        }
        const status = stop.current ? "Cancelled" : "Done";
        t.messages += r.messages; t.irrelevant += r.kinds.Irrelevant; t.forwarded += r.forwarded; t.failed.push(...failed); t.status = status;
        if (job) await finishTelegramImport(job, { status, messages: r.messages, irrelevant: r.kinds.Irrelevant, forwarded: r.forwarded, report: failed.slice(0, 500).map(({ message, date, url, reason }) => ({ message, date, url, reason: reason.slice(0, 200) })) });
      }
      if (stop.current) t.status = "Cancelled";
      setDone(t); reset(); setChats([]); setFiles([]); setPicked([]); setHidden(0);
      toast.success(t.status === "Done" ? "Import finished" : "Import stopped");
      if (t.added + t.updated + t.wanted > 0) {
        setBusy({ step: "match", pct: 0, label: "Looking for matches" });
        const found = await matchAll((a, left) => setBusy({ step: "match", pct: Math.round((a / (a + left || 1)) * 100), label: `Looking for matches: ${n(a)} of ${n(a + left)} requirements checked` })).catch(() => null);
        setDone({ ...t, found });
      }
    } catch (e) { setError(`The import stopped after ${n(t.added)} listings and ${n(t.wanted)} WTB posts. Import the same file again to continue; nothing is added twice. (${e instanceof Error && e.message ? e.message : "No connection"})`); }
    setBusy(null);
    router.refresh();
  }

  const shown = chats.filter((c) => c.name.toLowerCase().includes(find.trim().toLowerCase()));
  const listings = read?.flatMap((r) => r.listings) ?? [], wanted = read?.flatMap((r) => r.wanted) ?? [], failed = read?.flatMap((r) => r.failed) ?? [];
  const k = (key: keyof ReadChat["kinds"]) => sum(read ?? [], (r) => r.kinds[key]);
  const steps = busy && busy.step !== "open";
  return (
    <div className="space-y-5">
      <div onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void open(e.dataTransfer.files); }} className="flex flex-col items-center gap-3 rounded-xl border border-dashed bg-background px-4 py-9 text-center">
        <span className="rounded-full bg-brand-soft p-3 text-brand">{busy?.step === "open" ? <Loader2 className="size-6 animate-spin" /> : <FileJson2 className="size-6" />}</span>
        <p className="text-sm font-medium break-all">{busy?.step === "open" ? busy.label : files.length ? files.join(", ") : "Drop your result.json files here"}</p>
        <p className="max-w-md text-[13px] text-muted-foreground">Files are read on this device. Only listings and WTB posts from the channels you choose are saved, and no message goes to an AI service.</p>
        <input ref={input} type="file" accept=".json,application/json" multiple className="sr-only" tabIndex={-1} aria-label="Telegram export files" onChange={(e) => void open(e.target.files)} />
        <Button type="button" variant={chats.length ? "outline" : "default"} disabled={!!busy} onClick={() => input.current?.click()}><Upload />{chats.length ? "Add more files" : "Choose files"}</Button>
      </div>
      {error && <p role="alert" className="flex items-start gap-2 rounded-lg bg-bad-soft px-4 py-3 text-sm whitespace-pre-line text-bad"><TriangleAlert className="mt-0.5 size-4 shrink-0" />{error}</p>}

      {chats.length > 0 && (
        <section aria-label="Channels in your files">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold">Choose the channels to import</h3>
            {chats.length > 1 && <Button size="sm" variant="ghost" disabled={!!busy} onClick={() => { reset(); setPicked(picked.length === chats.length ? [] : chats.map((c) => c.id)); }}>{picked.length === chats.length ? "Clear all" : "Select all"}</Button>}
          </div>
          {chats.length > 6 && <div className="relative mb-3"><Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" /><Input value={find} onChange={(e) => setFind(e.target.value)} aria-label="Search channel name" placeholder="Search channel name" className="bg-card pl-9" /></div>}
          <ul className="max-h-80 divide-y overflow-y-auto rounded-lg border">{shown.map((c) => (
            <li key={c.id}><label className="flex cursor-pointer items-center gap-3 px-4 py-3 text-sm hover:bg-accent"><Checkbox checked={picked.includes(c.id)} disabled={!!busy} onCheckedChange={(v) => { reset(); setPicked((p) => (v === true ? [...p, c.id] : p.filter((x) => x !== c.id))); }} />
              <span className="min-w-0 flex-1"><span className="block truncate font-medium">{c.name}</span><span className="block text-[13px] text-muted-foreground">{c.group ? "Group" : "Channel"}, {some(c.messages.length, "message")}{c.from && `, ${formatDate(c.from)} to ${formatDate(c.to)}`}</span></span></label></li>
          ))}{!shown.length && <li className="px-4 py-3 text-sm text-muted-foreground">No channel has this name.</li>}</ul>
          {hidden > 0 && <p className="mt-2 text-[13px] text-muted-foreground">Left out: {some(hidden, "personal chat")}, bots and saved messages included.</p>}
          <div className="mt-4 flex flex-wrap items-end gap-3">
            <label className="text-sm font-medium [&>div]:mt-1.5">Messages from<NativeSelect value={range} disabled={!!busy} className="bg-card font-normal" onChange={(e) => { reset(); setRange(e.target.value); }}>{RANGES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</NativeSelect></label>
            {range === "own" && <><label className="text-sm font-medium">First day<Input type="date" value={from} max={to || undefined} disabled={!!busy} onChange={(e) => { reset(); setFrom(e.target.value); }} className="mt-1.5 w-auto bg-card font-normal" /></label><label className="text-sm font-medium">Last day<Input type="date" value={to} min={from || undefined} disabled={!!busy} onChange={(e) => { reset(); setTo(e.target.value); }} className="mt-1.5 w-auto bg-card font-normal" /></label></>}
            <Button disabled={!picked.length || !!busy} onClick={() => void check()}>{busy?.step === "read" ? <Loader2 className="animate-spin" /> : <Search />}Preview messages</Button>
          </div>
          <label className="mt-4 flex items-start gap-3 text-sm"><Checkbox checked={forwarded} disabled={!!busy} onCheckedChange={(v) => { reset(); setForwarded(v === true); }} className="mt-0.5" /><span>Include posts forwarded from other channels. Tick this only if those channels agreed too.</span></label>
        </section>
      )}
      {steps && <><Bar value={busy.pct} label={busy.label} />{busy.step !== "match" && <Button variant="outline" size="sm" className="bg-card" onClick={() => { stop.current = true; }}><X />{busy.step === "save" ? "Cancel import" : "Cancel"}</Button>}</>}

      {read && !busy && (
        <section aria-label="Preview">
          <h3 ref={reveal} className="mb-3 font-semibold">What is in these messages</h3>
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-5" data-testid="telegram-preview">
            <Figure label="Total messages" value={sum(read, (r) => r.messages)} /><Figure label="Property listings" value={listings.length} note={[k("Auction") && `${n(k("Auction"))} auction`, k("New Project") && `${n(k("New Project"))} new project`, k("For Rent") && `${n(k("For Rent"))} for rent`].filter(Boolean).join(", ") || undefined} />
            <Figure label="WTB requirements" value={wanted.length} note={k("Want To Rent") ? `${n(k("Want To Rent"))} want to rent` : undefined} /><Figure label="Irrelevant messages" value={k("Irrelevant")} /><Figure label="Forwarded, left out" value={sum(read, (r) => r.forwarded)} />
          </dl>
          <p className="mt-2 text-[13px] text-muted-foreground">Counted from your files. Listings can outnumber messages, because one message may hold several. Duplicates are counted while saving.</p>
          <Tabs defaultValue="wts" className="mt-4">
            <TabsList><TabsTrigger value="wts">Listings</TabsTrigger><TabsTrigger value="wtb">WTB</TabsTrigger>{failed.length > 0 && <TabsTrigger value="bad">Not readable</TabsTrigger>}</TabsList>
            <TabsContent value="wts"><ul className="max-h-96 divide-y overflow-y-auto rounded-lg border">{listings.slice(0, 50).map(({ fields: f, review }) => (
              <li key={f.source_key} className="flex items-start justify-between gap-3 px-4 py-3 text-sm"><div className="min-w-0"><p className="truncate font-medium">{f.title}</p>
                <p className="text-[13px] text-muted-foreground">{[f.offer, f.category ?? "Type unknown", f.area ?? f.city ?? "Location unknown", f.bedrooms ? `${f.bedrooms} bed` : null, f.tenure, f.bumi_status].filter(Boolean).join(", ")}</p>{review.length > 0 && <p className="text-[13px] break-words text-warn">{review.join(" ")}</p>}</div>
                <p className="shrink-0 text-right font-semibold tabular-nums">{f.asking_price ? formatRM(Number(f.asking_price)) : f.rental_price ? `${formatRM(Number(f.rental_price))}/month` : "Price unknown"}</p></li>
            ))}{!listings.length && <li className="px-4 py-3 text-sm text-muted-foreground">No listing found in this period.</li>}</ul></TabsContent>
            <TabsContent value="wtb"><ul className="max-h-96 divide-y overflow-y-auto rounded-lg border">{wanted.slice(0, 50).map((w) => <li key={w.key} className="px-4 py-3 text-sm"><p className="font-medium break-words">{w.criteria.reqs.filter((r) => r.level === "must").map(reqText).join(", ")}</p><p className="line-clamp-2 text-[13px] break-words text-muted-foreground">{w.message}</p></li>)}{!wanted.length && <li className="px-4 py-3 text-sm text-muted-foreground">No WTB post found in this period.</li>}</ul></TabsContent>
            <TabsContent value="bad"><ul className="max-h-96 divide-y overflow-y-auto rounded-lg border">{failed.slice(0, 50).map((x, i) => <li key={i} className="px-4 py-3 text-sm">{x.channel}, message {x.message}: {x.reason}</li>)}</ul></TabsContent>
          </Tabs>
          {Math.max(listings.length, wanted.length) > 50 && <p className="mt-2 text-[13px] text-muted-foreground">The first 50 of each are shown.</p>}
          <label className="mt-5 flex items-start gap-3 text-sm"><Checkbox checked={allowed} onCheckedChange={(v) => setAllowed(v === true)} className="mt-0.5" /><span>The owners or admins of these channels agreed that I keep their posts for my own use.</span></label>
          <Button className="mt-4 bg-brand hover:bg-brand/90" disabled={!allowed || !(listings.length + wanted.length)} onClick={() => void save()}><Upload />Import {some(listings.length, "listing")} and {some(wanted.length, "WTB post")}</Button>
        </section>
      )}

      {done && (
        <section ref={reveal} aria-label="Import result" className="rounded-xl border border-brand/40 bg-card p-5">
          <p role="status" className="mb-4 flex items-center gap-2 font-semibold"><CheckCircle2 className="size-5 text-brand" />{done.status === "Done" ? "Import finished" : "Import stopped. What was saved before you cancelled is kept."}</p>
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-5" data-testid="telegram-result"><Figure label="Total messages" value={done.messages} /><Figure label="New listings" value={done.added} note={done.updated ? `${n(done.updated)} price updates` : undefined} /><Figure label="New WTB requirements" value={done.wanted} /><Figure label="Duplicates" value={done.repeated} note="Not added again" /><Figure label="Irrelevant messages" value={done.irrelevant} note={done.forwarded ? `and ${n(done.forwarded)} forwarded, left out` : undefined} /></dl>
          {done.found !== null && <p className="mt-4 text-sm">{done.found ? `${n(done.found)} possible ${done.found === 1 ? "match" : "matches"} found.` : "No new match between listings and requirements."}</p>}
          <div className="mt-4 flex flex-wrap gap-2"><Button asChild><Link href="/deals">Open Deal Matcher</Link></Button><Button asChild variant="outline"><Link href="/master?view=cards">View listings</Link></Button><Button asChild variant="outline"><Link href="/wanted">View WTB posts</Link></Button>
            {done.failed.length > 0 && <Button variant="outline" onClick={() => saveReport(done.failed)}><Download />{n(done.failed.length)} not saved: download report</Button>}</div>
        </section>
      )}
    </div>
  );
}

export type ImportedSource = { name: string; listings: number; wanted: number; repeated: number; last: string; messages: number; report: Skipped[] };
export function ImportedSources({ sources }: { sources: ImportedSource[] }) {
  return (
    <Panel title="Imported channels" className="mt-5"><ul className="divide-y">{sources.map((s) => (
      <li key={s.name} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3 text-sm first:pt-0 last:pb-0">
        <div className="min-w-0"><p className="font-medium break-words">{s.name}</p><p className="text-[13px] text-muted-foreground">Last import {formatDate(s.last)}, {some(s.messages, "message")} read, {some(s.listings, "listing")} and {some(s.wanted, "WTB post")} added, {some(s.repeated, "duplicate")}</p></div>
        <div className="flex flex-wrap gap-1">{s.report.length > 0 && <Button size="sm" variant="ghost" onClick={() => saveReport(s.report)}><Download />Report</Button>}
          <ConfirmDelete title={`Remove everything from ${s.name}?`} confirmLabel="Remove" success="Imported data removed" action={() => removeTelegramSource(s.name)}
            description={`Listings and WTB posts that came from this channel's export files are deleted, with their notes and matches. A listing that was also posted in another imported channel stays. Listings from your bot stay too.`}
            trigger={<Button variant="ghost" size="sm" className="text-muted-foreground">Remove data</Button>} /></div>
      </li>
    ))}</ul></Panel>
  );
}
