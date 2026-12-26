import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { AdButtons, KeepFresh } from "@/components/assistant/controls";
import { AddOwnerLead, AdPageLink, StagePicker } from "@/components/assistant/stages";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader, Panel, StatusBadge } from "@/components/shared/display";
import { needsYou } from "@/lib/assistant/inbox";
import type { Facts } from "@/lib/assistant/rules";
import { OWNER_STAGES } from "@/lib/constants";
import { formatDateTime, whatsappUrl } from "@/lib/format";
import { param, type Params } from "@/lib/queries";
import { getProfile, requireOwner } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Owner Assistant" };
const HANDLER: Record<string, string> = { AI: "Assistant", Human: "You", "Opted Out": "Opted out" };

const TONE: Record<string, string> = { Raw: "border bg-card", KIV: "bg-secondary text-foreground", Genuine: "bg-info-soft text-info", "Pending Inspection": "bg-warn-soft text-warn", Available: "bg-ok-soft text-ok", "Closed / Booked": "bg-primary text-primary-foreground" };

export default async function AssistantPage({ searchParams }: { searchParams: Promise<Params> }) {
  const { supabase } = await requireOwner();
  const asked = param(await searchParams, "stage"), stage = OWNER_STAGES.find((s) => s === asked);
  let query = supabase.from("assistant_chats").select("*, assistant_messages(author, body, media, state, at)");
  if (stage) query = query.eq("stage", stage);
  const [h, profile, link, counts, chats, ads] = await Promise.all([
    headers(), getProfile(), supabase.from("lead_links").select("token, active").maybeSingle(),
    Promise.all(OWNER_STAGES.map((s) => supabase.from("assistant_chats").select("id", { count: "exact", head: true }).eq("stage", s))),
    query.order("last_in_at", { ascending: false }).limit(200)
      .order("at", { referencedTable: "assistant_messages", ascending: false }).limit(5, { referencedTable: "assistant_messages" }),
    supabase.from("assistant_ads").select("*").eq("use", "New").order("created_at", { ascending: false }).limit(50),
  ]);
  const failed = chats.error ?? ads.error ?? link.error ?? counts.find((c) => c.error)?.error;
  if (failed) throw new Error(failed.message);
  const list = chats.data!.map((c) => ({ ...c, need: needsYou(c, c.assistant_messages), last: c.assistant_messages.find((m) => m.state !== "Rejected" && m.state !== "Draft") }));
  const rows = [...list.filter((c) => c.need), ...list.filter((c) => !c.need)];
  const who = (c: (typeof rows)[number]) => (c.facts as Partial<Facts>).name || c.name || c.phone || "WhatsApp client";
  return (
    <>
      <KeepFresh />
      <PageHeader title="Owner Assistant" description="Leads from your Facebook ads. Personal chats never appear here."><AddOwnerLead /></PageHeader>
      <AdPageLink klOwner={profile.ren_number?.replace(/\D/g, "") === "35921"} active={link.data?.active ?? false} phone={Boolean(profile.phone)} url={link.data && `${h.get("x-forwarded-proto") ?? "http"}://${h.get("x-forwarded-host") ?? h.get("host")}/w/${link.data.token}`} />
      <nav aria-label="Categories" className="mb-5 grid grid-cols-3 gap-2.5 lg:grid-cols-6">
        {OWNER_STAGES.map((s, i) => (
          <Link key={s} href={stage === s ? "/assistant" : `/assistant?stage=${encodeURIComponent(s)}`} aria-current={stage === s ? "true" : undefined} className={cn("rounded-2xl p-3 font-semibold transition hover:brightness-97", TONE[s], stage === s && "ring-2 ring-ring ring-offset-2 ring-offset-background")}>
            <span className="block text-2xl leading-tight font-extrabold tabular-nums">{(counts[i].count ?? 0).toLocaleString()}</span><span className="block text-[13px] leading-snug">{s}</span>
          </Link>
        ))}
      </nav>
      {stage && <p className="mb-3 text-sm text-muted-foreground">Showing <b className="text-foreground">{stage}</b>. <Link href="/assistant" className="font-medium text-brand hover:underline">Show all</Link></p>}
      <div className="space-y-5">
        {ads.data!.length > 0 && (
          <Panel title="New ads" bodyClass="px-5 py-1">
            <ul className="divide-y">
              {ads.data!.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                  <div className="min-w-0"><p className="font-medium break-words">{a.headline || "Ad without a headline"}</p><p className="text-[13px] text-muted-foreground">{a.chats} {a.chats === 1 ? "message" : "messages"}, not answered by the assistant. Is this ad for property owners?</p></div>
                  <AdButtons id={a.id} use={a.use} />
                </li>
              ))}
            </ul>
          </Panel>
        )}
        {rows.length === 0 ? stage ? <EmptyState icon={MessageCircle} title={`No leads under ${stage}`} /> : (
          <EmptyState icon={MessageCircle} title="No leads yet" description="Everyone who fills in the page from your ad appears here. You can also add a lead yourself." />) : (
          <ul className="divide-y rounded-xl border bg-card">
            {rows.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-x-4 gap-y-2.5 px-4 py-3.5 sm:px-5">
                <Link href={`/assistant/${c.id}`} className="group min-w-0 flex-1 basis-64">
                  <span className="flex flex-wrap items-center gap-2 text-sm font-semibold group-hover:underline">{who(c)}{c.score && <StatusBadge value={c.score} />}</span>
                  <span className="mt-0.5 block truncate text-[13px] text-muted-foreground">{c.last ? c.last.body ?? `[${c.last.media ?? "message"}]` : c.note ?? (c.phone && `+${c.phone}`)}</span>
                  <span className="mt-1.5 flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground">
                    {c.need ? <span className="rounded-md bg-warn-soft px-2 py-0.5 text-xs font-medium text-warn">{c.need}</span> : <span>{c.ad_id === "page" ? "From your ad" : c.ad_id === "manual" ? "Added by you" : HANDLER[c.handler]}</span>}
                    {formatDateTime(c.last_in_at)}
                  </span>
                </Link>
                <span className="flex w-full items-center gap-2 sm:w-auto">
                  <StagePicker id={c.id} name={who(c)} stage={c.stage} className="sm:w-48" />
                  {c.phone && <Button asChild variant="outline" size="icon" className="bg-card"><a href={whatsappUrl(c.phone)} target="_blank" rel="noopener noreferrer" aria-label="Open WhatsApp" title="Open WhatsApp"><MessageCircle /></a></Button>}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
