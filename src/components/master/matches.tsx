"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Link2, MessageCircle, Split } from "lucide-react";
import { toast } from "sonner";
import { AreaField, FormErrors, readForm, SubmitButton, TextField, useFormAction } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { confirmAvailable, decideMatch, markAsked, matchByCode, saveAgentNote } from "@/lib/actions/matches";
import { AVAILABILITIES } from "@/lib/constants";
import { relativeDay, whatsappUrl } from "@/lib/format";
import { agentListMessage, priceLabel, type Listing } from "@/lib/share";
import type { Profile } from "@/lib/types";
import { QuickSelect } from "./controls";

export function MatchButtons({ listing, others, name }: { listing: string; others: string[]; name?: string }) {
  const { pending, run } = useFormAction();
  const decide = (same: boolean) => run(() => decideMatch(listing, others, same), () => { toast.success(same ? "Marked as the same property" : "Kept as different properties"); });
  const many = others.length > 1;
  return (
    <div className="flex flex-wrap gap-2">
      <Button size="sm" variant="outline" className="bg-card" disabled={pending} aria-label={name && `Same property: ${name}`} onClick={() => decide(true)}><Link2 />{many ? "All the same" : "Same property"}</Button>
      <Button size="sm" variant="ghost" disabled={pending} aria-label={name && `Different: ${name}`} onClick={() => decide(false)}><Split />{many ? "All different" : "Different"}</Button>
    </div>
  );
}

export function SeparateButton({ listing, other }: { listing: string; other: string }) {
  const { pending, run } = useFormAction();
  return <Button size="sm" variant="ghost" className="text-muted-foreground" disabled={pending} onClick={() => run(() => decideMatch(listing, [other], false), () => { toast.success("Separated"); })}>Separate</Button>;
}

export function MatchByCode({ listing }: { listing: string }) {
  const { pending, errors, run } = useFormAction();
  return (
    <FormErrors errors={errors}>
      <form className="flex items-start gap-2" onSubmit={(e) => { e.preventDefault(); const f = e.currentTarget; run(() => matchByCode(listing, readForm(f)), () => { f.reset(); toast.success("Marked as the same property"); }); }}>
        <TextField name="code" label="Report a duplicate" placeholder="ML-00012" autoComplete="off" maxLength={20} className="flex-1" />
        <SubmitButton pending={pending} variant="outline" className="mt-5.5 bg-card">Link</SubmitButton>
      </form>
    </FormErrors>
  );
}

export function StillAvailable({ id, name }: { id: string; name?: string }) {
  const { pending, run } = useFormAction();
  return <Button size="sm" variant="outline" className="bg-card" disabled={pending} aria-label={name && `Still available: ${name}`} onClick={() => run(() => confirmAvailable(id), () => { toast.success("Checked today"); })}><Check />Still available</Button>;
}

/** Opens WhatsApp and remembers that the agent was asked. Nothing is sent by the app. */
export function AskLink({ href, ids, children, ...props }: { href: string; ids: string[]; children: React.ReactNode } & Pick<React.ComponentProps<typeof Button>, "variant" | "className">) {
  const { run } = useFormAction();
  return <Button asChild {...props}><a href={href} target="_blank" rel="noopener noreferrer" onClick={() => run(() => markAsked(ids))}>{children}</a></Button>;
}

export type DueListing = Listing & { id: string; code: string; availability: string; asked_at: string | null; verified_at: string | null };
/** One message for several listings of the same agent. */
export function AskAgent({ phone, me, listings }: { phone: string; me: Profile; listings: DueListing[] }) {
  const [off, setOff] = useState<string[]>(() => listings.slice(10).map((l) => l.id));
  const chosen = listings.filter((l) => !off.includes(l.id));
  return (
    <>
      <ul className="divide-y">
        {listings.map((l) => (
          <li key={l.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 first:pt-0">
            <Checkbox aria-label={`Ask about ${l.title}`} checked={!off.includes(l.id)} onCheckedChange={(v) => setOff(v === true ? off.filter((x) => x !== l.id) : [...off, l.id])} />
            <div className="min-w-0 flex-1 basis-48 text-sm">
              <Link href={`/master/${l.id}`} className="block truncate font-medium hover:underline">{l.title}</Link>
              <p className="text-[13px] text-muted-foreground">{[l.code, priceLabel(l) !== "–" && priceLabel(l), l.asked_at && `asked ${relativeDay(l.asked_at).toLowerCase()}`, l.verified_at ? `checked ${relativeDay(l.verified_at).toLowerCase()}` : "never checked"].filter(Boolean).join(" · ")}</p>
            </div>
            <div className="flex items-end gap-2">
              <QuickSelect id={l.id} field="availability" label={`Availability of ${l.code}`} value={l.availability} options={AVAILABILITIES} />
              <StillAvailable id={l.id} name={l.code} />
            </div>
          </li>
        ))}
      </ul>
      <div className="mt-4 border-t pt-4">
        {chosen.length > 0 && chosen.length <= 20 ? <AskLink className="bg-brand hover:bg-brand/90" ids={chosen.map((l) => l.id)} href={whatsappUrl(phone, agentListMessage(chosen, me))}><MessageCircle />Ask about {chosen.length} {chosen.length === 1 ? "listing" : "listings"}</AskLink>
          : <Button disabled><MessageCircle />{chosen.length ? "Choose up to 20" : "Choose a listing"}</Button>}
        <p className="mt-2 text-xs text-muted-foreground">Opens WhatsApp with one message for all of them. You press send.</p>
      </div>
    </>
  );
}

export function AgentNote({ agentKey, note }: { agentKey: string; note: string }) {
  const { pending, errors, run } = useFormAction();
  return (
    <FormErrors errors={errors}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); const f = e.currentTarget; run(() => saveAgentNote(agentKey, readForm(f)), () => { toast.success("Note saved"); }); }}>
        <AreaField name="note" label="Your note" defaultValue={note} maxLength={2000} placeholder="Fast to reply, prefers WhatsApp" />
        <SubmitButton pending={pending} variant="outline" className="bg-card">Save note</SubmitButton>
      </form>
    </FormErrors>
  );
}
