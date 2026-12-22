"use client";

import { useRef, useState } from "react";
import { CheckCircle2, ImagePlus, X } from "lucide-react";
import { AreaField, FormErrors, readForm, SubmitButton, TextField, useFormAction } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import { submitListing } from "@/lib/actions/submissions";
import { uploadSubmissionPhotos } from "@/lib/photos";

const MAX = 10;
export function SubmissionForm({ token, owner }: { token: string; owner: string }) {
  const { pending, errors, run } = useFormAction(), input = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]), [note, setNote] = useState(""), [sent, setSent] = useState<{ failed: number } | null>(null);
  if (sent) return (
    <div role="status" className="rounded-xl border bg-card p-6 text-center"><CheckCircle2 className="mx-auto size-8 text-brand" /><p className="mt-3 font-semibold">Listing sent. Terima kasih!</p>
      <p className="mt-1 text-sm text-muted-foreground">{sent.failed ? `${sent.failed} photos could not be sent. Send those to ${owner} on WhatsApp.` : `${owner} will check it before using it.`}</p><Button className="mt-5" variant="outline" onClick={() => { setSent(null); setFiles([]); }}>Send another listing</Button></div>
  );
  const add = (list: FileList | null) => {
    const ok = [...(list ?? [])].filter((f) => f.type.startsWith("image/") && f.type !== "image/svg+xml" && f.size <= 25 * 1024 * 1024), all = [...files, ...ok].slice(0, MAX);
    setNote(all.length < files.length + (list?.length ?? 0) ? `Up to ${MAX} photos, each under 25 MB. Some were skipped.` : ""); setFiles(all);
    if (input.current) input.current.value = "";
  };
  const tick = (name: string, label: string) => <label className="flex items-start gap-3 text-sm"><input type="checkbox" name={name} className="mt-0.5 size-4 shrink-0 accent-brand" /><span>{label}</span></label>;
  return (
    <FormErrors errors={errors}>
      <form noValidate className="space-y-5 rounded-xl border bg-card p-5" onSubmit={(e) => {
        e.preventDefault();
        const v = readForm(e.currentTarget), on = (k: string) => v[k] === "on";
        run(async () => {
          const r = await submitListing(token, { ...v, agree: on("agree"), coa_ok: on("coa_ok"), ads_ok: on("ads_ok"), photos_ok: on("photos_ok") });
          if (!r.ok) return r;
          return { ok: true, data: { failed: files.length ? await uploadSubmissionPhotos(r.data.folder, files).catch(() => files.length) : 0 } };
        }, (d) => setSent(d));
      }}>
        <AreaField name="message" label="Listing details" required rows={9} maxLength={8000} placeholder={"DS Terrace Kajang, 22x70, FH, 4R3B\nTaman, area, asking price, size"} />
        <div>
          <input ref={input} type="file" multiple accept="image/jpeg,image/png,image/webp" className="sr-only" tabIndex={-1} aria-label="Choose photos" onChange={(e) => add(e.target.files)} />
          <Button type="button" variant="outline" disabled={pending || files.length >= MAX} onClick={() => input.current?.click()}><ImagePlus />Add photos</Button>
          {files.length > 0 && <ul className="mt-3 space-y-1 text-sm">{files.map((f, i) => <li key={`${f.name}-${i}`} className="flex items-center justify-between gap-2"><span className="min-w-0 truncate">{f.name}</span><button type="button" aria-label={`Remove ${f.name}`} disabled={pending} onClick={() => setFiles(files.filter((_, j) => j !== i))} className="rounded p-1.5 text-muted-foreground hover:bg-accent"><X className="size-4" /></button></li>)}</ul>}
          {note && <p className="mt-2 text-xs text-warn">{note}</p>}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField name="agent_name" label="Your name" required autoComplete="name" maxLength={160} /><TextField name="agent_phone" label="Your phone" required type="tel" autoComplete="tel" maxLength={30} />
          <TextField name="agency_name" label="Agency" maxLength={160} /><TextField name="agent_ren" label="REN number" maxLength={40} />
          <TextField name="source_url" label="Link to the original post" className="sm:col-span-2" placeholder="https://t.me/..." maxLength={600} />
        </div>
        <fieldset className="space-y-3"><legend className="mb-3 text-[13px] font-medium">What {owner} may do</legend>
          {tick("coa_ok", "Co-agency is welcome")}{tick("ads_ok", "May advertise this listing")}{tick("photos_ok", "May use these photos in advertisements")}</fieldset>
        <div className="border-t pt-5">{tick("agree", `I may share this listing, and I agree that ${owner} keeps these details and my contact in a private database.`)}{errors.agree && <p className="mt-1 text-xs text-destructive">{errors.agree}</p>}</div>
        <SubmitButton pending={pending} className="w-full sm:w-auto">{pending ? "Sending" : "Send listing"}</SubmitButton>
      </form>
    </FormErrors>
  );
}
