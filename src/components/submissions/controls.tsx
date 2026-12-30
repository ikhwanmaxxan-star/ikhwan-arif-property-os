"use client";

import { useRouter } from "next/navigation";
import { Check, Link2, MessageCircle, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDelete } from "@/components/shared/confirm-delete";
import { useFormAction } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { acceptSubmission, deleteSubmission, newSubmissionLink, setSubmissionLink } from "@/lib/actions/submissions";

export function SubmissionLink({ url, active }: { url: string | null; active: boolean }) {
  const { pending, run } = useFormAction();
  const make = () => run(newSubmissionLink, () => { toast.success("Link ready"); });
  if (!url) return <Button disabled={pending} onClick={make}><Link2 />Create my link</Button>;
  const text = `Hi, boleh hantar listing co-agency terus melalui link ni: ${url}`;
  return (
    <div>
      <Input readOnly value={url} aria-label="Your submission link" className="bg-background font-mono text-xs" onFocus={(e) => e.target.select()} />
      <div className="mt-3 flex flex-wrap gap-2">
        {active && <><Button onClick={() => navigator.clipboard.writeText(url).then(() => toast.success("Link copied"), () => toast.error("Could not copy. Select the link and copy it."))}><Link2 />Copy link</Button>
          <Button asChild variant="outline"><a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer"><MessageCircle />Share on WhatsApp</a></Button></>}
        <Button variant="outline" disabled={pending} onClick={() => run(() => setSubmissionLink(!active), () => { toast.success(active ? "Link closed" : "Link open"); })}>{active ? "Close link" : "Open link"}</Button>
        <ConfirmDelete title="Make a new link?" description="The old link stops working. Agents who have it will need the new one." confirmLabel="Make new link" success="New link ready" action={newSubmissionLink} trigger={<Button variant="ghost"><RefreshCw />New link</Button>} />
      </div>
      {!active && <p className="mt-3 text-sm text-warn">The link is closed. Agents cannot send listings.</p>}
    </div>
  );
}

export function SubmissionButtons({ id, isNew }: { id: string; isNew: boolean }) {
  const { pending, run } = useFormAction(), router = useRouter();
  return (
    <div className="flex flex-wrap gap-2">
      {isNew && <Button disabled={pending} onClick={() => run(() => acceptSubmission(id), (d) => {
        toast.success(d.listings === 1 ? "Added to your listings" : `${d.listings} listings added`);
        if (d.review) toast.warning(`Transferred ${d.moved} photos. Check the submission files and listing before deleting anything.`);
        router.refresh();
      })}><Check />Add to my listings</Button>}
      <ConfirmDelete title={isNew ? "Reject this listing?" : "Delete this record?"} description={isNew ? "The message and its photos will be deleted." : "The listing stays. Any files still attached to this submission will be deleted. Save them first."} action={() => deleteSubmission(id)} confirmLabel={isNew ? "Reject" : "Delete"} success={isNew ? "Listing rejected" : "Deleted"} trigger={<Button variant="outline">{isNew ? "Reject" : "Delete"}</Button>} />
    </div>
  );
}
