"use client";

import { useState } from "react";
import { MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { markAsked } from "@/lib/actions/matches";
import { whatsappUrl } from "@/lib/format";

/** Shows the message first. Nothing is sent until the user presses send in WhatsApp. */
export function WhatsAppDialog({ label, to, phone, text, asks }: { label: string; to: string; phone: string; text: string; asks?: string }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(text);
  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) setValue(text); }}>
      <DialogTrigger asChild><Button size="sm" variant="outline" className="bg-card"><MessageCircle />{label}</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Message {to}</DialogTitle><DialogDescription>Change anything you like. WhatsApp opens with this text, and you press send there.</DialogDescription></DialogHeader>
        <Textarea aria-label="Message" rows={10} maxLength={3000} value={value} onChange={(e) => setValue(e.target.value)} className="max-h-[50dvh]" />
        <DialogFooter><Button asChild className="bg-brand hover:bg-brand/90"><a href={whatsappUrl(phone, value)} target="_blank" rel="noopener noreferrer" onClick={() => { if (asks) void markAsked([asks]).catch(() => {}); setOpen(false); }}><MessageCircle />Open WhatsApp</a></Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
