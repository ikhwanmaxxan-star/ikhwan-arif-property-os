"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Copy, Heart, MessageCircle, Share2 } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDelete } from "@/components/shared/confirm-delete";
import { useFormAction } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { NativeSelect } from "@/components/ui/native-select";
import { deleteProperty, setFavourite, setPropertyStatus } from "@/lib/actions/properties";
import { PROPERTY_STATUSES, shown } from "@/lib/constants";
import type { SignedImage } from "@/lib/types";
import { cn } from "@/lib/utils";

export function FavouriteButton({ id, value, className }: { id: string; value: boolean; className?: string }) {
  const { pending, run } = useFormAction();
  const label = value ? "Remove from favourites" : "Add to favourites";
  return (
    <button type="button" aria-label={label} title={label} aria-pressed={value} disabled={pending}
      className={cn("rounded-md border bg-card p-2 text-muted-foreground hover:text-foreground disabled:opacity-50", className)}
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); run(() => setFavourite(id, !value)); }}>
      <Heart className={cn("size-4", value && "fill-destructive text-destructive")} />
    </button>
  );
}

export function StatusSelect({ id, value }: { id: string; value: string }) {
  const { pending, run } = useFormAction();
  return (
    <NativeSelect aria-label="Property status" className="bg-card" value={value} disabled={pending}
      onChange={(e) => { const v = e.target.value; run(() => setPropertyStatus(id, v), () => { toast.success(`Marked as ${v}`); }); }}>
      {PROPERTY_STATUSES.map((s) => <option key={s} value={s}>{shown(s)}</option>)}
    </NativeSelect>
  );
}

export function DeleteProperty({ id, code }: { id: string; code: string }) {
  const router = useRouter();
  return (
    <ConfirmDelete title={`Delete ${code}?`} description="The listing, its photos and its links to leads will be permanently removed. This cannot be undone."
      action={() => deleteProperty(id)} success={`${code} deleted`} onDone={() => router.replace("/properties")} />
  );
}

export async function copyText(text: string, done = "Marketing details copied") {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // Older browsers, or a page without clipboard permission
    const t = Object.assign(document.createElement("textarea"), { value: text });
    document.body.append(t);
    t.select();
    const ok = document.execCommand("copy");
    t.remove();
    if (!ok) return void toast.error("Could not copy. Your browser blocked clipboard access.");
  }
  toast.success(done);
}

export function ShareButtons({ title, text }: { title: string; text: string }) {
  const nativeShare = async () => {
    if (!navigator.share) return copyText(text);
    try {
      await navigator.share({ title, text });
    } catch (e) {
      if ((e as Error).name !== "AbortError") toast.error("Could not open the share menu.");
    }
  };
  return (
    <>
      <Button variant="outline" onClick={() => copyText(text)}><Copy />Copy details</Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild><Button variant="outline"><Share2 />Share</Button></DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem asChild><a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer"><MessageCircle />WhatsApp</a></DropdownMenuItem>
          <DropdownMenuItem onSelect={nativeShare}><Share2 />Other apps</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}

export function Gallery({ images, title }: { images: SignedImage[]; title: string }) {
  const [i, setI] = useState(0);
  const current = images[Math.min(i, images.length - 1)];
  const move = (n: number) => setI((x) => (Math.min(x, images.length - 1) + n + images.length) % images.length);
  const arrow = "absolute top-1/2 -translate-y-1/2 rounded-full bg-white/90 p-2 shadow hover:bg-white";
  return (
    <div>
      <div className="relative aspect-[16/10] overflow-hidden rounded-xl border bg-sidebar">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={current.url} alt={`${title}, photo ${images.indexOf(current) + 1} of ${images.length}`} className="size-full object-contain" />
        {images.length > 1 && (
          <>
            <button type="button" aria-label="Previous photo" className={cn(arrow, "left-3")} onClick={() => move(-1)}><ChevronLeft className="size-5" /></button>
            <button type="button" aria-label="Next photo" className={cn(arrow, "right-3")} onClick={() => move(1)}><ChevronRight className="size-5" /></button>
          </>
        )}
      </div>
      {images.length > 1 && (
        <div className="mt-2 flex gap-2 overflow-x-auto p-0.5 pb-1">
          {images.map((m, n) => (
            <button key={m.id} type="button" aria-label={`Show photo ${n + 1}`} aria-current={m === current} onClick={() => setI(n)}
              className={cn("h-14 w-20 shrink-0 overflow-hidden rounded-md border", m === current && "ring-2 ring-brand")}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={m.thumb} alt="" className="size-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
