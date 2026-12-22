"use client";

import { Bookmark, BookmarkCheck, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useFormAction } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import { setShortlist } from "@/lib/actions/matching";

export function ShortlistToggle({ leadId, listingId, name, on }: { leadId: string; listingId: string; name: string; on: boolean }) {
  const { pending, run } = useFormAction();
  return (
    <Button size="sm" variant={on ? "secondary" : "outline"} aria-pressed={on} aria-label={`Shortlist for ${name}`} disabled={pending}
      onClick={() => run(() => setShortlist(leadId, listingId, !on), () => { toast.success(on ? "Removed from shortlist" : `Shortlisted for ${name}`); })}>
      {pending ? <Loader2 className="animate-spin" /> : on ? <BookmarkCheck /> : <Bookmark />}{on ? "Shortlisted" : "Shortlist"}
    </Button>
  );
}
