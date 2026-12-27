"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Bot, Copy, Hand, Loader2, Plug, Send, UserX } from "lucide-react";
import { toast } from "sonner";
import { copyText } from "@/components/properties/controls";
import { ConfirmDelete } from "@/components/shared/confirm-delete";
import { AreaField, FormErrors, readForm, SubmitButton, TextField, useFormAction } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import { acceptAppointment, approveDraft, connectWhatsApp, createAddress, handBack, markPersonal, rejectDraft, saveServices, sendReply, setAdUse, setMode, takeOver, unblock } from "@/lib/actions/assistant";
import { cn } from "@/lib/utils";

const MODES = [["Off", "Answers nobody"], ["Draft", "You approve each reply"], ["Live", "Replies by itself"]] as const;
export function ModeSwitch({ mode }: { mode: string }) {
  const { pending, run } = useFormAction();
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5" data-mode={mode}>
      <div role="group" aria-label="Assistant mode" className="flex rounded-lg border bg-card p-0.5">
        {MODES.map(([m]) => (
          <button key={m} type="button" disabled={pending} aria-pressed={mode === m} onClick={() => mode !== m && run(() => setMode(m), () => { toast.success(m === "Off" ? "The assistant is off" : `The assistant is in ${m} mode`); })}
            className={cn("h-8 rounded-md px-3.5 text-sm font-medium text-muted-foreground disabled:opacity-60", mode === m && (m === "Live" ? "bg-ok-soft text-ok" : m === "Draft" ? "bg-warn-soft text-warn" : "bg-secondary text-foreground"))}>{m}</button>
        ))}
      </div>
      <span className="text-[13px] text-muted-foreground">{MODES.find(([m]) => m === mode)?.[1]}</span>
    </div>
  );
}

const TABS = [["/assistant", "Conversations"], ["/assistant/leads", "Owner Leads"], ["/assistant/practice", "Practice"], ["/assistant/settings", "Settings"]] as const;
export function AssistantTabs() {
  const path = usePathname(), active = TABS.findLast(([h]) => path.startsWith(h))?.[0];
  return (
    <nav aria-label="Owner Assistant" className="flex flex-wrap gap-1">
      {TABS.map(([href, label]) => <Link key={href} href={href} aria-current={active === href ? "page" : undefined} className={cn("rounded-lg px-3 py-1.5 text-sm font-medium text-muted-foreground hover:bg-accent", active === href && "bg-secondary text-foreground")}>{label}</Link>)}
    </nav>
  );
}

/** Looks for new messages while the page is open and visible. */
export function KeepFresh() {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === "visible") router.refresh(); }, 10_000);
    return () => clearInterval(t);
  }, [router]);
  return null;
}

export function AdButtons({ id, use }: { id: string; use: string }) {
  const { pending, run } = useFormAction();
  return (
    <div className="flex shrink-0 gap-2">
      {use !== "Owner" && <Button size="sm" disabled={pending} onClick={() => run(() => setAdUse(id, "Owner"), () => { toast.success("Marked as an owner ad"); })}>Owner ad</Button>}
      {use !== "Ignore" && <Button size="sm" variant="outline" className="bg-card" disabled={pending} onClick={() => run(() => setAdUse(id, "Ignore"), () => { toast.success("This ad is ignored"); })}>Ignore</Button>}
    </div>
  );
}

// ------------------------------------------------------------------ one chat
export function DraftForm({ id, body }: { id: string; body: string }) {
  const { pending, errors, run } = useFormAction();
  return (
    <FormErrors errors={errors}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); const f = e.currentTarget; run(() => approveDraft(id, readForm(f)), () => { toast.success("Reply sent"); }); }}>
        <AreaField name="body" label="Suggested reply" defaultValue={body} rows={4} maxLength={4000} required hint="Change anything you like before sending." />
        <div className="flex flex-wrap gap-2">
          <SubmitButton pending={pending}><Send />Send this reply</SubmitButton>
          <Button type="button" variant="outline" disabled={pending} onClick={() => run(() => rejectDraft(id), () => { toast.success("Reply thrown away"); })}>Reject</Button>
        </div>
      </form>
    </FormErrors>
  );
}

export function ReplyForm({ chatId, ai }: { chatId: string; ai: boolean }) {
  const { pending, errors, run } = useFormAction();
  return (
    <FormErrors errors={errors}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); const f = e.currentTarget; run(() => sendReply(chatId, readForm(f)), () => { f.reset(); toast.success("Reply sent"); }); }}>
        <AreaField name="body" label="Your reply" rows={2} maxLength={4000} required hint={ai ? "Sending this takes the chat over from the assistant." : undefined} />
        <SubmitButton pending={pending}><Send />Send</SubmitButton>
      </form>
    </FormErrors>
  );
}

export function HandlerButton({ chatId, handler }: { chatId: string; handler: string }) {
  const { pending, run } = useFormAction();
  if (handler === "AI") return <Button disabled={pending} onClick={() => run(() => takeOver(chatId), () => { toast.success("You have taken over"); })}>{pending ? <Loader2 className="animate-spin" /> : <Hand />}Take over</Button>;
  if (handler === "Human") return <Button variant="outline" disabled={pending} onClick={() => run(() => handBack(chatId), () => { toast.success("The assistant will answer the next message"); })}>{pending ? <Loader2 className="animate-spin" /> : <Bot />}Hand back to AI</Button>;
  return null;
}

export function PersonalButton({ chatId }: { chatId: string }) {
  const router = useRouter();
  return (
    <ConfirmDelete title="Is this a personal chat?" confirmLabel="Delete chat" success="Chat deleted" action={() => markPersonal(chatId)} onDone={() => router.replace("/assistant")}
      description="The conversation is deleted from this app and the assistant will never answer this number. A lead or task already made from it stays until you delete it. Your WhatsApp is not changed."
      trigger={<Button variant="ghost" className="text-muted-foreground"><UserX />Personal chat</Button>} />
  );
}

export function MeetingForm({ chatId, now }: { chatId: string; now: string }) {
  const { pending, errors, run } = useFormAction();
  return (
    <FormErrors errors={errors}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); const f = e.currentTarget; run(() => acceptAppointment(chatId, readForm(f)), () => { toast.success("Added to your calendar. Check the message below, then send it."); }); }}>
        <TextField name="starts_at" label="Meeting time" type="datetime-local" min={now} required />
        <SubmitButton pending={pending}>Accept meeting</SubmitButton>
      </form>
    </FormErrors>
  );
}

// ------------------------------------------------------------------ settings
export function ConnectWhatsApp({ exists }: { exists: boolean }) {
  const { pending, run } = useFormAction();
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">Tells 360dialog to deliver your messages to this app. It does not switch the assistant on.</p>
      <Button variant={exists ? "outline" : "default"} disabled={pending} onClick={() => run(connectWhatsApp, () => { toast.success("WhatsApp is connected. Send a test message from an ad in a minute."); })}>
        {pending ? <Loader2 className="animate-spin" /> : <Plug />}Connect WhatsApp
      </Button>
      <details className="text-sm">
        <summary className="cursor-pointer text-muted-foreground">Give the address to your partner yourself</summary>
        <div className="pt-3"><AddressBox exists={exists} /></div>
      </details>
    </div>
  );
}

export function AddressBox({ exists }: { exists: boolean }) {
  const { pending, run } = useFormAction();
  const [address, setAddress] = useState("");
  if (address) return (
    <div className="space-y-2">
      <TextField name="address" label="Address for WhatsApp messages" readOnly value={address} onFocus={(e) => e.currentTarget.select()} hint="Copy it now: it is not shown again. Treat it like a password and give it only to your WhatsApp partner." />
      <Button variant="outline" onClick={() => copyText(address, "Address copied")}><Copy />Copy address</Button>
    </div>
  );
  const create = () => run(createAddress, (a) => setAddress(a));
  if (!exists) return <Button disabled={pending} onClick={create}>{pending && <Loader2 className="animate-spin" />}Create address</Button>;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button variant="outline" disabled={pending} onClick={create}>{pending && <Loader2 className="animate-spin" />}Make a new address</Button>
      <span className="text-[13px] text-muted-foreground">The old address stops working at once.</span>
    </div>
  );
}

export function ServicesForm({ text }: { text: string }) {
  const { pending, errors, run } = useFormAction();
  return (
    <FormErrors errors={errors}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); const f = e.currentTarget; run(() => saveServices(readForm(f)), () => { toast.success("Saved. Run the test conversations again before Live."); }); }}>
        <AreaField name="services" label="How your service helps" defaultValue={text} rows={4} maxLength={1500} required hint="The assistant only offers what is written here. Changing it ends Live until the tests pass again." />
        <SubmitButton pending={pending}>Save</SubmitButton>
      </form>
    </FormErrors>
  );
}

export function Unblock({ id }: { id: string }) {
  const { pending, run } = useFormAction();
  return <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => unblock(id), () => { toast.success("Removed from the personal list"); })}>Remove</Button>;
}
