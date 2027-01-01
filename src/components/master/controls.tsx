"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Archive, ArchiveRestore, Check, Copy, Heart, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { copyText } from "@/components/properties/controls";
import { ConfirmDelete } from "@/components/shared/confirm-delete";
import { FormErrors, readForm, SubmitButton, TextField, useFormAction } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { addAlias, addListingNote, deleteAlias, deleteListing, deleteListingNote, setListingFavourite, updateListing } from "@/lib/actions/master";
import { shown } from "@/lib/constants";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

export function MasterFavourite({ id, propertyId, value, className }: { id: string; propertyId: string | null; value: boolean; className?: string }) {
  const { pending, run } = useFormAction();
  const label = value ? "Remove from favourites" : "Add to favourites";
  return (
    <button type="button" aria-label={label} title={label} aria-pressed={value} disabled={pending} onClick={() => run(() => setListingFavourite(id, propertyId, !value))}
      className={cn("relative z-10 rounded-md border bg-card p-2 text-muted-foreground hover:text-foreground disabled:opacity-50", className)}>
      <Heart className={cn("size-4", value && "fill-destructive text-destructive")} />
    </button>
  );
}

export function QuickSelect({ id, field, label, value, options }: { id: string; field: string; label: string; value: string; options: readonly string[] }) {
  const { pending, run } = useFormAction();
  return (
    <label className="block min-w-0 [&>div]:w-full">
      <span className="mb-1.5 block text-xs text-muted-foreground">{label}</span>
      <NativeSelect aria-label={label} className="bg-card" value={value} disabled={pending} onChange={(e) => { const v = e.target.value; run(() => updateListing(id, field, v), () => { toast.success(`${label}: ${shown(v)}`); }); }}>
        {options.map((o) => <option key={o} value={o}>{shown(o)}</option>)}
      </NativeSelect>
    </label>
  );
}

export const CopyButton = ({ text }: { text: string }) => <Button variant="outline" className="bg-card" onClick={() => copyText(text, "Property details copied")}><Copy />Copy details</Button>;

export function ArchiveButton({ id, archived }: { id: string; archived: boolean }) {
  const { pending, run } = useFormAction();
  return (
    <Button variant="outline" className="bg-card" disabled={pending} onClick={() => run(() => updateListing(id, "archived", !archived), () => { toast.success(archived ? "Listing restored" : "Listing archived"); })}>
      {pending ? <Loader2 className="animate-spin" /> : archived ? <ArchiveRestore /> : <Archive />}{archived ? "Restore" : "Archive"}
    </Button>
  );
}

export function MarkChecked({ id }: { id: string }) {
  const { pending, run } = useFormAction();
  return <Button size="sm" variant="outline" className="bg-card text-foreground" disabled={pending} onClick={() => run(() => updateListing(id, "review_note", null), () => { toast.success("Marked as checked"); })}><Check />Mark as checked</Button>;
}

export function DeleteListing({ id, code }: { id: string; code: string }) {
  const router = useRouter();
  return <ConfirmDelete title={`Delete ${code}?`} description="The listing, its notes and its price history will be permanently removed. To hide it instead, archive it." action={() => deleteListing(id)} success={`${code} deleted`} onDone={() => router.replace("/master")} />;
}

export function ListingNotes({ id, notes }: { id: string; notes: { id: string; body: string; created_at: string }[] }) {
  const [body, setBody] = useState("");
  const { pending, run } = useFormAction();
  return (
    <div>
      <form onSubmit={(e) => { e.preventDefault(); run(() => addListingNote(id, body), () => { setBody(""); toast.success("Note added"); }); }}>
        <Textarea aria-label="New note" rows={2} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Only you can see this" className="bg-card" />
        <SubmitButton pending={pending} size="sm" className="mt-2">Add note</SubmitButton>
      </form>
      {notes.length > 0 && (
        <ul className="mt-4 divide-y border-t">
          {notes.map((n) => (
            <li key={n.id} className="flex items-start gap-3 py-3">
              <div className="min-w-0 flex-1"><p className="text-sm break-words whitespace-pre-line">{n.body}</p><p className="mt-1 text-xs text-muted-foreground">{formatDateTime(n.created_at)}</p></div>
              <ConfirmDelete title="Delete this note?" description="This cannot be undone." action={() => deleteListingNote(n.id)} success="Note deleted"
                trigger={<button type="button" aria-label="Delete note" className="rounded p-1.5 text-muted-foreground hover:bg-accent hover:text-destructive"><Trash2 className="size-4" /></button>} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Personal short forms, e.g. "rh" for Residensi Harmoni */
export function AliasManager({ aliases }: { aliases: { id: string; alias: string; meaning: string }[] }) {
  const { pending, errors, run } = useFormAction();
  return (
    <div>
      <p className="mb-4 text-sm text-muted-foreground">Common ones such as KL, PJ, TTDI and n9 already work. Add your own for projects and places you search often.</p>
      <form noValidate onSubmit={(e) => { e.preventDefault(); const form = e.currentTarget; run(() => addAlias(readForm(form)), () => { form.reset(); toast.success("Short form added"); }); }}>
        <FormErrors errors={errors}>
          <div className="grid items-start gap-3 sm:grid-cols-[1fr_2fr_auto]">
            <TextField name="alias" label="Short form" placeholder="rh" maxLength={60} autoComplete="off" />
            <TextField name="meaning" label="Full name" placeholder="Residensi Harmoni" maxLength={120} autoComplete="off" />
            <SubmitButton pending={pending} className="sm:mt-6">Add</SubmitButton>
          </div>
        </FormErrors>
      </form>
      {aliases.length > 0 && (
        <ul className="mt-4 divide-y border-t">
          {aliases.map((a) => (
            <li key={a.id} className="flex items-center gap-3 py-2 text-sm">
              <span className="w-24 shrink-0 truncate font-medium">{a.alias}</span><span className="min-w-0 flex-1 truncate">{a.meaning}</span>
              <button type="button" disabled={pending} aria-label={`Delete ${a.alias}`} onClick={() => run(() => deleteAlias(a.id), () => { toast.success("Short form deleted"); })} className="rounded p-1.5 text-muted-foreground hover:bg-accent hover:text-destructive"><Trash2 className="size-4" /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
