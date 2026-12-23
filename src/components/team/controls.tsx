"use client";

import { useState } from "react";
import { Copy, KeyRound, MessageCircle, Pause, Play, X } from "lucide-react";
import { toast } from "sonner";
import { copyText } from "@/components/properties/controls";
import { ConfirmDelete } from "@/components/shared/confirm-delete";
import { FormErrors, readForm, SubmitButton, TextField, useFormAction } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cancelInvite, inviteMember, passwordLink, pauseMember } from "@/lib/actions/team";

function LinkBox({ link, reset }: { link: string; reset?: boolean }) {
  const text = reset ? `Salam, ni link untuk buat password baru HartaOS. Link ni untuk awak seorang je dan boleh guna sekali:\n${link}`
    : `Salam, ni link untuk buka akaun HartaOS awak. Tekan link, isi nama dan buat password sendiri. Link ni untuk awak seorang je dan boleh guna sekali:\n${link}`;
  return (
    <div className="space-y-3">
      <input readOnly value={link} aria-label="Link to send" onFocus={(e) => e.target.select()} className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm" />
      <div className="flex flex-wrap gap-2">
        <Button asChild><a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer"><MessageCircle />Send by WhatsApp</a></Button>
        <Button variant="outline" onClick={() => copyText(text, "Message copied")}><Copy />Copy message</Button>
      </div>
      <p className="text-[13px] text-muted-foreground">Send it to that person only. It works once, for 7 days, and is not shown again.</p>
    </div>
  );
}

export function InviteForm() {
  const { pending, errors, run } = useFormAction();
  const [made, setMade] = useState<{ email: string; link: string } | null>(null);
  return (
    <div className="space-y-5">
      <FormErrors errors={errors}>
        <form noValidate className="flex flex-col gap-3 sm:flex-row sm:items-start" onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget, input = readForm(form);
          run(() => inviteMember(input), (link) => { setMade({ email: String(input.email), link }); form.reset(); });
        }}>
          <TextField name="email" label="Member's email" type="email" autoComplete="off" required className="flex-1" hint="They sign in with this email." />
          <SubmitButton pending={pending} className="sm:mt-6">Create link</SubmitButton>
        </form>
      </FormErrors>
      {made && <div className="rounded-xl border bg-background p-4"><p className="mb-3 text-sm font-medium break-words" role="status">Link for {made.email}</p><LinkBox link={made.link} /></div>}
    </div>
  );
}

export function MemberActions({ id, name, paused }: { id: string; name: string; paused: boolean }) {
  const { pending, run } = useFormAction();
  const [link, setLink] = useState("");
  return (
    <div className="flex flex-wrap gap-2">
      {paused ? <Button size="sm" disabled={pending} onClick={() => run(() => pauseMember(id, false), () => { toast.success("Access is back on"); })}><Play />Allow again</Button> : (
        <>
          <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => passwordLink(id), setLink)}><KeyRound />New password link</Button>
          <ConfirmDelete title={`Pause ${name}?`} confirmLabel="Pause access" success="Access paused" action={() => pauseMember(id, true)}
            description="They are signed out and cannot sign in. Their records are kept, and you can allow them again."
            trigger={<Button size="sm" variant="ghost" className="text-muted-foreground"><Pause />Pause access</Button>} />
        </>
      )}
      <Dialog open={Boolean(link)} onOpenChange={(o) => !o && setLink("")}>
        <DialogContent><DialogHeader><DialogTitle>New password link for {name}</DialogTitle><DialogDescription>Their current password works until they use it.</DialogDescription></DialogHeader><LinkBox link={link} reset /></DialogContent>
      </Dialog>
    </div>
  );
}

export function CancelInvite({ id }: { id: string }) {
  const { pending, run } = useFormAction();
  return <Button size="sm" variant="ghost" className="text-muted-foreground" disabled={pending} onClick={() => run(() => cancelInvite(id), () => { toast.success("Invitation cancelled"); })}><X />Cancel</Button>;
}
