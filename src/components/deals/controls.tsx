"use client";

import { toast } from "sonner";
import { Bookmark, CheckCheck, CircleCheckBig, EyeOff, Loader2, RotateCcw, Trash2 } from "lucide-react";
import { ConfirmDelete } from "@/components/shared/confirm-delete";
import { AreaField, FormErrors, readForm, SubmitButton, useFormAction } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import { deleteWanted, saveWaTemplates, setDealStatus } from "@/lib/actions/deals";
import { WA_BLANKS, WA_DEFAULTS } from "@/lib/wa-templates";

const STEPS = { Saved: ["Save", Bookmark, "Opportunity saved"], Contacted: ["Mark as contacted", CheckCheck, "Marked as contacted"], Closed: ["Close", CircleCheckBig, "Opportunity closed"], Hidden: ["Not suitable", EyeOff, "Hidden from your matches"], New: ["Reopen", RotateCcw, "Opportunity reopened"] } as const;
const NEXT: Record<string, (keyof typeof STEPS)[]> = { New: ["Saved", "Contacted", "Hidden"], Saved: ["Contacted", "Closed", "Hidden"], Contacted: ["Closed", "Hidden"], Closed: ["New"] };

export function DealSteps({ id, status }: { id: string; status: string }) {
  const { pending, run } = useFormAction();
  return (NEXT[status] ?? []).map((to) => {
    const [label, Icon, done] = STEPS[to];
    return <Button key={to} size="sm" variant="ghost" disabled={pending} onClick={() => run(() => setDealStatus(id, to), () => { toast.success(done); })}>{pending ? <Loader2 className="animate-spin" /> : <Icon />}{label}</Button>;
  });
}

export const DeleteWanted = ({ id }: { id: string }) => (
  <ConfirmDelete title="Delete this WTB post?" description="Its matches in Deal Matcher are removed too. The Telegram message is not affected." action={() => deleteWanted(id)} success="WTB post deleted"
    trigger={<Button size="sm" variant="ghost" className="text-muted-foreground"><Trash2 />Delete</Button>} />
);

export function WaTemplates({ listing, buyer }: { listing: string | null; buyer: string | null }) {
  const { pending, errors, run } = useFormAction();
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); const input = readForm(e.currentTarget); run(() => saveWaTemplates(input), () => { toast.success("Messages saved"); }); }}>
      <FormErrors errors={errors}>
        <p className="mb-4 text-sm text-muted-foreground">Used in Deal Matcher. Words in curly brackets are filled in for you. You see every message before it opens in WhatsApp, and only you can send it.</p>
        <div className="space-y-4">
          <AreaField name="wa_listing" label="To the listing agent" rows={8} maxLength={1000} defaultValue={listing ?? WA_DEFAULTS.wa_listing} hint={`You can use ${WA_BLANKS.wa_listing.join(" ")}`} />
          <AreaField name="wa_buyer" label="To the buyer's agent" rows={7} maxLength={1000} defaultValue={buyer ?? WA_DEFAULTS.wa_buyer} hint={`You can use ${WA_BLANKS.wa_buyer.join(" ")}. Leave a box empty to return to the original message.`} />
        </div>
        <SubmitButton pending={pending} className="mt-5">Save messages</SubmitButton>
      </FormErrors>
    </form>
  );
}
