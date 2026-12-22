"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, Loader2, Pause, RefreshCw, Unplug } from "lucide-react";
import { toast } from "sonner";
import { copyText } from "@/components/properties/controls";
import { ConfirmDelete } from "@/components/shared/confirm-delete";
import { FormErrors, readForm, SubmitButton, TextField, useFormAction } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { allowChannel, connectBot, disconnectBot, forgetChannel, pauseChannel } from "@/lib/actions/telegram";

export function ConnectBot() {
  const { pending, errors, run } = useFormAction();
  return (
    <FormErrors errors={errors}>
      <form className="flex flex-col gap-3 sm:flex-row sm:items-start" onSubmit={(e) => { e.preventDefault(); const f = e.currentTarget; run(() => connectBot(readForm(f)), () => { toast.success("Bot connected"); }); }}>
        <TextField name="token" label="Bot token" type="password" autoComplete="off" spellCheck={false} required className="flex-1" hint="Used once to connect, then thrown away. It is not saved." />
        <SubmitButton pending={pending} className="sm:mt-6">Connect bot</SubmitButton>
      </form>
    </FormErrors>
  );
}

export function RefreshButton({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  return <Button variant="outline" className="bg-card" onClick={() => router.refresh()}><RefreshCw />{children}</Button>;
}

export const CopyInvite = ({ text }: { text: string }) => <Button variant="outline" className="bg-card" onClick={() => copyText(text, "Message copied")}><Copy />Copy message</Button>;

export const DisconnectBot = ({ id }: { id: string }) => (
  <ConfirmDelete title="Disconnect the bot?" confirmLabel="Disconnect" success="Bot disconnected" action={() => disconnectBot(id)}
    description="New messages will not be saved. Listings already in your Master List stay."
    trigger={<Button variant="ghost" size="sm" className="text-muted-foreground"><Unplug />Disconnect</Button>} />
);

export function AllowChannel({ id, title, by }: { id: string; title: string; by: string | null }) {
  const [open, setOpen] = useState(false);
  const { pending, errors, run } = useFormAction();
  return (
    <Dialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
      <DialogTrigger asChild><Button size="sm"><Check />Allow</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Save listings from {title}?</DialogTitle><DialogDescription>New posts will go into your Master List. Older posts are not read.</DialogDescription></DialogHeader>
        <FormErrors errors={errors}>
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); const f = e.currentTarget; run(() => allowChannel(id, readForm(f)), () => { setOpen(false); toast.success("Channel allowed"); }); }}>
            <TextField name="allowed_by" label="Which admin agreed?" required maxLength={160} defaultValue={by ?? ""} placeholder="Name, and how they told you" />
            <label className="flex items-start gap-3 text-sm"><input type="checkbox" name="agreed" className="mt-0.5 size-4 accent-[var(--brand)]" /><span>The channel&apos;s owner or admin knows I save its listings for my own use, and agreed.{errors.agreed && <span className="block text-xs text-destructive">{errors.agreed}</span>}</span></label>
            <SubmitButton pending={pending}>Allow channel</SubmitButton>
          </form>
        </FormErrors>
      </DialogContent>
    </Dialog>
  );
}

export function PauseChannel({ id }: { id: string }) {
  const { pending, run } = useFormAction();
  return <Button size="sm" variant="outline" className="bg-card" disabled={pending} onClick={() => run(() => pauseChannel(id), () => { toast.success("Channel paused"); })}>{pending ? <Loader2 className="animate-spin" /> : <Pause />}Pause</Button>;
}

export const ForgetChannel = ({ id, title, count }: { id: string; title: string; count: number }) => (
  <ConfirmDelete title={`Remove ${title}?`} confirmLabel="Remove" success="Channel removed" action={() => forgetChannel(id)}
    description={`The ${count.toLocaleString()} listings saved from this channel will be deleted, with their notes. Ask the admin to take the bot out of the channel too.`}
    trigger={<Button variant="ghost" size="sm" className="text-muted-foreground">Remove</Button>} />
);
