"use client";

import { useEffect, useMemo, useRef } from "react";
import { ImagePlus, Star, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDelete } from "@/components/shared/confirm-delete";
import { useFormAction } from "@/components/shared/form";
import { deleteImage, setMainImage } from "@/lib/actions/properties";
import { MAX_IMAGES } from "@/lib/constants";
import type { SignedImage } from "@/lib/types";
import { cn } from "@/lib/utils";

const MAX_BYTES = 25 * 1024 * 1024;
const tile = "group relative aspect-[4/3] overflow-hidden rounded-lg border bg-muted";
const chip = "rounded-md bg-white/95 p-1.5 text-foreground shadow-sm hover:bg-white disabled:opacity-50";

/** Saved photos (edited live) plus new ones waiting for the form to be saved. */
export function PhotoField({ saved, staged, onStage }: { saved: SignedImage[]; staged: File[]; onStage: (f: File[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const { pending, run } = useFormAction();
  const previews = useMemo(() => staged.map((f) => URL.createObjectURL(f)), [staged]);
  useEffect(() => () => previews.forEach((u) => URL.revokeObjectURL(u)), [previews]);

  const add = (list: FileList | null) => {
    const files = [...(list ?? [])];
    const good = files.filter((f) => f.type.startsWith("image/") && f.type !== "image/svg+xml" && f.size <= MAX_BYTES);
    if (good.length < files.length) toast.error("Some files were skipped. Use photos under 25 MB.");
    const room = MAX_IMAGES - saved.length - staged.length;
    if (good.length > room) toast.error(`A listing can hold up to ${MAX_IMAGES} photos.`);
    onStage([...staged, ...good.slice(0, Math.max(0, room))]);
    if (input.current) input.current.value = "";
  };

  return (
    <div>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" tabIndex={-1} aria-label="Choose photos" onChange={(e) => add(e.target.files)} />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {saved.map((img) => (
          <div key={img.id} className={tile}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={img.thumb} alt="Property photo" className="size-full object-cover" />
            {img.is_main && <span className="absolute top-2 left-2 rounded-md bg-primary px-2 py-0.5 text-xs font-medium text-white">Main</span>}
            <div className="absolute top-2 right-2 flex gap-1">
              {!img.is_main && (
                <button type="button" className={chip} disabled={pending} title="Set as main photo" aria-label="Set as main photo" onClick={() => run(() => setMainImage(img.id), () => { toast.success("Main photo updated"); })}>
                  <Star className="size-4" />
                </button>
              )}
              <ConfirmDelete title="Delete this photo?" description="The photo is removed from the listing straight away." action={() => deleteImage(img.id)} success="Photo deleted"
                trigger={<button type="button" className={chip} title="Delete photo" aria-label="Delete photo"><Trash2 className="size-4" /></button>} />
            </div>
          </div>
        ))}
        {previews.map((src, i) => (
          <div key={src} className={tile}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt={staged[i]?.name ?? "New photo"} className="size-full object-cover" />
            <span className="absolute bottom-2 left-2 rounded-md bg-white/95 px-2 py-0.5 text-xs font-medium">{!saved.length && i === 0 ? "Main when saved" : "New"}</span>
            <button type="button" className={cn(chip, "absolute top-2 right-2")} aria-label="Remove photo" onClick={() => onStage(staged.filter((_, n) => n !== i))}><X className="size-4" /></button>
          </div>
        ))}
        <button type="button" onClick={() => input.current?.click()} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); add(e.dataTransfer.files); }}
          className="flex aspect-[4/3] flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-input text-sm text-muted-foreground hover:border-brand hover:text-brand">
          <ImagePlus className="size-5" />Add photos
        </button>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">JPG, PNG or WebP. New photos upload when you save. The first one becomes the main photo.</p>
    </div>
  );
}
