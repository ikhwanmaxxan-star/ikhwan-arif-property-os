import type { Metadata } from "next";
import { CircleCheck, CircleDashed } from "lucide-react";
import { AdButtons, AddressBox, ConnectWhatsApp, ServicesForm, Unblock } from "@/components/assistant/controls";
import { PageHeader, Panel, StatusBadge } from "@/components/shared/display";
import { aiReady } from "@/lib/assistant/ai";
import { alertsReady } from "@/lib/assistant/notify";
import { promptVersion } from "@/lib/assistant/prompt";
import { canConnect, whatsappReady } from "@/lib/assistant/whatsapp";
import { formatDateTime } from "@/lib/format";
import { requireOwner } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Assistant settings" };
const USE: Record<string, string> = { New: "Not answered yet", Owner: "Owner ad", Ignore: "Ignored" };

export default async function AssistantSettingsPage() {
  const { supabase } = await requireOwner();
  const [settings, ads, blocked, bot] = await Promise.all([
    supabase.from("assistant_settings").select("*").maybeSingle(),
    supabase.from("assistant_ads").select("*").order("created_at", { ascending: false }).limit(200),
    supabase.from("assistant_blocked").select("*").order("created_at", { ascending: false }).limit(200),
    supabase.from("telegram_bots").select("owner_chat_id").maybeSingle(),
  ]);
  const failed = settings.error ?? ads.error ?? blocked.error ?? bot.error;
  if (failed) throw new Error(failed.message);
  const s = settings.data, tested = Boolean(s && s.tested_version === promptVersion(s.services));
  const steps: [boolean, string, string][] = [
    [aiReady(), "AI connected", "Add ANTHROPIC_API_KEY in Vercel's project settings, then redeploy."],
    [Boolean(s), "WhatsApp address created", "Create it below and give it to your WhatsApp partner."],
    [whatsappReady(), "WhatsApp can send", "Add WHATSAPP_API_URL and WHATSAPP_API_KEY from your partner in Vercel, then redeploy."],
    [Boolean(s?.last_received_at), s?.last_received_at ? `Messages arrive, last one ${formatDateTime(s.last_received_at)}` : "Messages arrive", "Shows as done after the first message from an owner ad."],
    [alertsReady() && Boolean(bot.data?.owner_chat_id), "Telegram alerts", "Connect your bot under Telegram Sources and add its token as TELEGRAM_BOT_TOKEN in Vercel, then redeploy."],
    [ads.data!.some((a) => a.use === "Owner"), "An owner ad is marked", "New ads appear after their first message."],
    [tested, "Test conversations passed", "Run them under Practice."],
  ];
  return (
    <>
      <PageHeader title="Settings" description="What the assistant needs before it can answer clients." />
      <div className="space-y-5">
        <Panel title="Checklist" bodyClass="px-5 py-1">
          <ul className="divide-y">
            {steps.map(([ok, label, help]) => (
              <li key={help} className="flex gap-3 py-3 text-sm">{ok ? <CircleCheck className="size-5 shrink-0 text-ok" aria-label="Done" /> : <CircleDashed className="size-5 shrink-0 text-muted-foreground" aria-label="Not done" />}
                <span className="min-w-0"><span className="font-medium">{label}</span>{!ok && <span className="block text-[13px] break-words text-muted-foreground">{help}</span>}</span></li>
            ))}
          </ul>
        </Panel>
        <Panel title="WhatsApp connection">{canConnect() ? <ConnectWhatsApp exists={Boolean(s)} /> : <AddressBox exists={Boolean(s)} />}</Panel>
        {s && <Panel title="Your service"><ServicesForm key={s.services} text={s.services} /></Panel>}
        {ads.data!.length > 0 && (
          <Panel title="Ads" bodyClass="px-5 py-1">
            <ul className="divide-y">{ads.data!.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <div className="min-w-0"><p className="font-medium break-words">{a.headline || "Ad without a headline"}</p><p className="text-[13px] break-all text-muted-foreground">{a.chats} {a.chats === 1 ? "message" : "messages"} · {a.ad_id}</p></div>
                <span className="flex flex-wrap items-center gap-2"><StatusBadge value={USE[a.use]} /><AdButtons id={a.id} use={a.use} /></span>
              </li>))}</ul>
          </Panel>
        )}
        {blocked.data!.length > 0 && (
          <Panel title="Personal list" bodyClass="px-5 py-1">
            <ul className="divide-y">{blocked.data!.map((b) => <li key={b.id} className="flex items-center justify-between gap-3 py-2.5 text-sm"><span className="min-w-0 break-all">{b.phone ? `+${b.phone}` : b.contact}</span><Unblock id={b.id} /></li>)}</ul>
          </Panel>
        )}
      </div>
    </>
  );
}
