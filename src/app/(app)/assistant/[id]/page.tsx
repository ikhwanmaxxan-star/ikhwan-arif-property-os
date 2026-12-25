import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MessageCircle } from "lucide-react";
import { DraftForm, HandlerButton, KeepFresh, MeetingForm, PersonalButton, ReplyForm } from "@/components/assistant/controls";
import { NoteForm, StagePicker } from "@/components/assistant/stages";
import { Bubble, FactsList } from "@/components/assistant/facts";
import { PageHeader, Panel, StatusBadge } from "@/components/shared/display";
import { Button } from "@/components/ui/button";
import { EMPTY_FACTS, type Facts } from "@/lib/assistant/rules";
import { formatDateTime, toLocalInput, whatsappUrl } from "@/lib/format";
import { requireOwner } from "@/lib/supabase/server";
import { uuid } from "@/lib/validation";

export const metadata: Metadata = { title: "Conversation" };
const WHO: Record<string, string> = { AI: "Assistant", Ikhwan: "You" };
const STATE: Record<string, string> = { Sending: "sending", Sent: "sent", Delivered: "delivered", Read: "read", Failed: "not sent", Unknown: "may not have been sent" };

export default async function ChatPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!uuid.safeParse(id).success) notFound();
  const { supabase } = await requireOwner();
  const [chat, messages] = await Promise.all([
    supabase.from("assistant_chats").select("*").eq("id", id).maybeSingle(),
    supabase.from("assistant_messages").select("*").eq("chat_id", id).neq("state", "Rejected").order("at", { ascending: false }).limit(300),
  ]);
  const failed = chat.error ?? messages.error;
  if (failed) throw new Error(failed.message);
  const c = chat.data;
  if (!c) notFound();
  const facts: Facts = { ...EMPTY_FACTS, ...(c.facts as Partial<Facts>) }, all = messages.data!.toReversed(), draft = all.findLast((m) => m.state === "Draft");
  // Rendered per request, so the clock is current
  // eslint-disable-next-line react-hooks/purity
  const now = Date.now(), open = Date.parse(c.last_in_at) > now - 86_400_000, out = c.handler === "Opted Out", manual = c.number_id === "manual", who = facts.name || c.name || c.phone || "WhatsApp client";
  return (
    <>
      <KeepFresh />
      <PageHeader title={who} description={<span className="flex flex-wrap items-center gap-2">{c.phone && <span>+{c.phone}</span>}<StatusBadge value={c.handler === "AI" ? "Assistant is answering" : out ? "Opted out" : "You are answering"} />{c.handler_reason && <span>{c.handler_reason}</span>}</span>}>
        {!manual && <HandlerButton chatId={c.id} handler={c.handler} />}
        {c.phone && <Button variant="outline" asChild><a href={whatsappUrl(c.phone)} target="_blank" rel="noopener noreferrer"><MessageCircle />WhatsApp</a></Button>}
        {c.lead_id && <Button variant="outline" asChild><Link href={`/leads/${c.lead_id}`}>Open lead</Link></Button>}
        <PersonalButton chatId={c.id} />
      </PageHeader>
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="min-w-0 space-y-5 lg:col-span-2">
          {all.some((m) => m.state !== "Draft") && <Panel>
            <ul className="space-y-3">
              {all.filter((m) => m.state !== "Draft").map((m) => (
                <Bubble key={m.id} side={m.author === "Client" ? "client" : "us"} note={`${m.author === "Client" ? "" : `${WHO[m.author]}, `}${formatDateTime(m.at)}${STATE[m.state] ? `, ${STATE[m.state]}` : ""}`}>{m.body ?? `[${m.media ?? "message"}: open it on your phone]`}</Bubble>
              ))}
            </ul>
          </Panel>}
          {manual ? <p className="text-sm text-muted-foreground">{c.ad_id === "page" ? "This lead came from the page behind your ad." : "You added this lead yourself."} If this number writes to your business WhatsApp, the messages appear here.</p>
            : out ? <p className="text-sm text-muted-foreground">This client asked not to be messaged. If they write again, the chat comes back to you.</p>
            : !open ? <p className="text-sm text-muted-foreground">WhatsApp only allows replies from here within 24 hours of the client&apos;s last message. You can still write from your phone.</p>
            : <Panel>{draft ? <DraftForm key={draft.id} id={draft.id} body={draft.body ?? ""} /> : <ReplyForm chatId={c.id} ai={c.handler === "AI"} />}</Panel>}
        </div>
        <div className="min-w-0 space-y-5 max-lg:order-first">
          <Panel title="Category"><div className="space-y-4"><StagePicker id={c.id} name={who} stage={c.stage} /><NoteForm key={c.note} id={c.id} note={c.note} /></div></Panel>
          {c.appointment === "Proposed" && <Panel title="Meeting to confirm"><p className="mb-3 text-sm">The client asked for: <b>{facts.preferred_time}</b></p><MeetingForm chatId={c.id} now={toLocalInput(new Date(now))} /></Panel>}
          <Panel title="What is known"><FactsList facts={facts} score={c.score} /></Panel>
        </div>
      </div>
    </>
  );
}
