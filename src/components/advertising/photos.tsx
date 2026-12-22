"use client";

import { useRef, useState } from "react";
import { Download, ImagePlus, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDelete } from "@/components/shared/confirm-delete";
import { Button } from "@/components/ui/button";
import { addListingPhoto, deleteListingPhoto } from "@/lib/actions/ads";
import { MAX_IMAGES } from "@/lib/constants";
import { uploadPhotos } from "@/lib/photos";
import type { SignedImage } from "@/lib/types";

/** Photos the agent sent for a co-agent listing. */
export function ListingPhotos({ id, photos, allowed }: { id: string; photos: SignedImage[]; allowed: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState("");
  const add = async (list: FileList | null) => {
    const files = [...(list ?? [])].filter((f) => f.type.startsWith("image/") && f.type !== "image/svg+xml" && f.size <= 25 * 1024 * 1024).slice(0, MAX_IMAGES - photos.length);
    if (!files.length) return void toast.error(photos.length >= MAX_IMAGES ? `A listing can hold up to ${MAX_IMAGES} photos.` : "Use photos under 25 MB.");
    if (files.length < list!.length) toast.error("Some files were skipped.");
    setProgress(`0 of ${files.length}`);
    try {
      const failed = await uploadPhotos(id, files, (n) => setProgress(`${n} of ${files.length}`), addListingPhoto);
      if (failed.length) toast.error(`Could not save ${failed.join(", ")}`);
      if (failed.length < files.length) toast.success("Photos added");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setProgress("");
      if (input.current) input.current.value = "";
    }
  };
  return (
    <div>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" tabIndex={-1} aria-label="Choose listing photos" onChange={(e) => add(e.target.files)} />
      {photos.length > 0 && (
        <ul className="mb-4 grid grid-cols-3 gap-2 sm:grid-cols-5">
          {photos.map((p, i) => (
            <li key={p.id} className="relative aspect-[4/3] overflow-hidden rounded-lg border bg-muted">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <a href={p.url} target="_blank" rel="noopener noreferrer"><img src={p.thumb} alt={`Listing photo ${i + 1}`} className="size-full object-cover" /></a>
              <ConfirmDelete title="Delete this photo?" description="This cannot be undone." action={() => deleteListingPhoto(p.id)} success="Photo deleted"
                trigger={<button type="button" aria-label={`Delete photo ${i + 1}`} className="absolute top-1 right-1 rounded-md bg-white/95 p-1.5 shadow-sm hover:bg-white"><Trash2 className="size-3.5" /></button>} />
            </li>
          ))}
        </ul>
      )}
      <Button variant="outline" className="bg-card" disabled={Boolean(progress)} onClick={() => input.current?.click()}>{progress ? <><Loader2 className="animate-spin" />Uploading {progress}</> : <><ImagePlus />Add photos</>}</Button>
      <p className="mt-2 text-xs text-muted-foreground">{allowed ? "The agent allows these photos in your ads." : "Kept private. They cannot be used in an ad until Photo permission is Allowed."}</p>
    </div>
  );
}

/** Phones get the share sheet, so photos can go straight to the gallery; computers get files. */
export function DownloadPhotos({ urls, code }: { urls: string[]; code: string }) {
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      const files = await Promise.all(urls.map(async (u, i) => {
        const r = await fetch(u);
        if (!r.ok) throw new Error("expired");
        return new File([await r.blob()], `${code}-${String(i + 1).padStart(2, "0")}.jpg`, { type: "image/jpeg" });
      }));
      if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files })) {
        try { await navigator.share({ files }); return; } catch (e) { if ((e as Error).name === "AbortError") return; }
      }
      for (const f of files) {
        const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(f), download: f.name });
        a.click();
        await new Promise((r) => setTimeout(r, 250));
        setTimeout(() => URL.revokeObjectURL(a.href), 30_000);
      }
      toast.success(`${files.length} ${files.length === 1 ? "photo" : "photos"} downloaded`);
    } catch {
      toast.error("Could not download the photos. Refresh the page and try again.");
    } finally {
      setBusy(false);
    }
  };
  return <Button variant="outline" className="bg-card" disabled={busy} onClick={save}>{busy ? <Loader2 className="animate-spin" /> : <Download />}Download {urls.length} {urls.length === 1 ? "photo" : "photos"}</Button>;
}
