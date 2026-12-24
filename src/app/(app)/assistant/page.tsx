import type { Metadata } from "next";
import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { AdButtons, KeepFresh } from "@/components/assistant/controls";
import { EmptyState, PageHeader, Panel, StatusBadge } from "@/components/shared/display";
import { needsYou } from "@/lib/assistant/inbox";
import type { Facts } from "@/lib/assistant/rules";
import { formatDateTime } from "@/lib/format";
import { requireOwner } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Owner Assistant" };
const HANDLER: Record<string, string> = { AI: "Assistant", Human: "You", "Opted Out": "Opted out" };

export default async function AssistantPage() {
  const { supabase } = await requireOwner();
  const [chats, ads] = await Promise.all([
    supabase.from("assistant_chats").select("*, assistant_messages(author, body, media, state, at)").order("last_in_at", { ascending: false }).limit(200)
      .order("at", { referencedTable: "assistant_messages", ascending: false }).limit(5, { referencedTable: "assistant_messages" }),
    supabase.from("assistant_ads").select("*").eq("use", "New").order("created_at", { ascending: false }).limit(50),
  ]);
  const failed = chats.error ?? ads.error;
  if (failed) throw new Error(failed.message);
  const list = chats.data!.map((c) => ({ ...c, need: needsYou(c, c.assistant_messages), last: c.assistant_messages.find((m) => m.state !== "Rejected" && m.state !== "Draft") }));
  const rows = [...list.filter((c) => c.need), ...list.filter((c) => !c.need)];
  return (
    <>
      <KeepFresh />
      <PageHeader title="Owner Assistant" description="Owners who wrote to you from a Facebook ad. Personal chats never appear here." />
      <div className="space-y-5">
        {ads.data!.length > 0 && (
          <Panel title="New ads" bodyClass="px-5 py-1">
            <ul className="divide-y">
              {ads.data!.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                  <div className="min-w-0"><p className="font-medium break-words">{a.headline || "Ad without a headline"}</p><p className="text-[13px] text-muted-foreground">{a.chats} {a.chats === 1 ? "message" : "messages"}, not answered. Is this ad for property owners?</p></div>
                  <AdButtons id={a.id} use={a.use} />
                </li>
              ))}
            </ul>
          </Panel>
        )}
        {rows.length === 0 ? <EmptyState icon={MessageCircle} title="No conversations yet" description="They appear here when someone writes from an ad you marked as an owner ad." /> : (
          <ul className="divide-y rounded-xl border bg-card">
            {rows.map((c) => (
              <li key={c.id}>
                <Link href={`/assistant/${c.id}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-3.5 hover:bg-accent">
                  <span className="min-w-0 flex-1 basis-56">
                    <span className="flex flex-wrap items-center gap-2 text-sm font-medium">{(c.facts as Partial<Facts>).name || c.name || c.phone || "WhatsApp client"}{c.score && <StatusBadge value={c.score} />}</span>
                    <span className="mt-0.5 block truncate text-[13px] text-muted-foreground">{c.last ? c.last.body ?? `[${c.last.media ?? "message"}]` : ""}</span>
                  </span>
                  <span className="flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground">
                    {c.need ? <span className="rounded-md bg-warn-soft px-2 py-0.5 text-xs font-medium text-warn">{c.need}</span> : <span>{HANDLER[c.handler]}</span>}
                    {formatDateTime(c.last_in_at)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
