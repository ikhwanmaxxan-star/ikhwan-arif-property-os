import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { AllowChannel, ConnectBot, CopyInvite, DisconnectBot, ForgetChannel, PauseChannel, RefreshButton } from "@/components/master/telegram";
import { DemoButton } from "@/components/layout/top-bar";
import { ImportedSources, TelegramExport, type ImportedSource } from "@/components/master/telegram-export";
import { PageHeader, Panel, StatusBadge } from "@/components/shared/display";
import { Button } from "@/components/ui/button";
import { formatDate, formatDateTime } from "@/lib/format";
import { getProfile, requireUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Telegram" };
type Job = { source_channel: string | null; added: number; wanted: number; repeated: number; messages: number; created_at: string; report: unknown };
type Report = { message: number; date: string; url: string; reason: string }[];
function bySource(jobs: Job[]): ImportedSource[] {
  const map = new Map<string, ImportedSource>();
  for (const j of jobs) {
    const name = j.source_channel ?? "Unnamed channel", s = map.get(name) ?? { name, listings: 0, wanted: 0, repeated: 0, messages: 0, last: j.created_at, report: [] };
    s.listings += j.added; s.wanted += j.wanted; s.repeated += j.repeated; s.messages += j.messages;
    s.report.push(...(j.report as Report).map((r) => ({ ...r, channel: name })));
    map.set(name, s);
  }
  return [...map.values()];
}
const LIGHT: Record<string, string> = { Allowed: "Connected", Waiting: "Waiting for you", Paused: "Paused", Removed: "Disconnected" };
const STATUS: Record<string, string> = { Waiting: "Waiting for your approval. Nothing is saved yet.", Paused: "Paused. New posts are not saved.", Removed: "The bot was taken out of this channel." };

export default async function TelegramPage() {
  const { supabase } = await requireUser();
  const [profile, jobs, bots, channels] = await Promise.all([
    getProfile(),
    supabase.from("import_jobs").select("source_channel, added, wanted, repeated, messages, created_at, report").eq("kind", "Telegram Export").order("created_at", { ascending: false }).limit(1000),
    supabase.from("telegram_bots").select("id, username, link_code, owner_chat_id, import_id, last_received_at").maybeSingle(),
    supabase.from("telegram_channels").select("*, import_jobs(added, updated)").order("created_at", { ascending: false }),
  ]);
  const failed = bots.error ?? channels.error ?? jobs.error;
  if (failed) throw new Error(failed.message);
  const bot = bots.data, sources = bySource(jobs.data!);
  const usernames = Object.fromEntries(channels.data!.flatMap((c) => (c.username ? [[String(c.chat_id).replace(/^-100/, ""), c.username]] : [])));
  const linked = Boolean(bot?.owner_chat_id);
  const invite = bot && `Salam, saya nak minta izin simpan listing dari channel ni dalam sistem carian peribadi saya, supaya senang saya padankan dengan buyer. Untuk kegunaan saya sendiri sahaja, tak dikongsi atau diiklankan tanpa izin.\n\nKalau setuju, boleh tambah bot @${bot.username} sebagai admin channel. Bot ni tak perlu apa-apa kuasa, jadi semua pilihan boleh ditutup. Bila-bila masa nak berhenti, buang je bot tu dan saya akan padam listing yang disimpan.`;
  return (
    <>
      <PageHeader title="Telegram Sources" description="Bring in many messages at once from an export, or let new posts arrive through your bot." />
      <div className="space-y-5">
        <Panel title="Import exported channels" action={<span id="export" className="scroll-mt-24 text-[13px] text-muted-foreground">Many messages at once</span>}>
          <details className="mb-5 text-sm"><summary className="cursor-pointer font-medium text-brand">How to export a channel</summary>
            <ol className="mt-3 list-decimal space-y-1.5 pl-5">
              <li>Open <a href="https://desktop.telegram.org" target="_blank" rel="noreferrer" className="font-medium text-brand underline">Telegram Desktop</a> on your computer. The phone app cannot export.</li>
              <li>Open the channel, press the three dots at the top right, then <b>Export chat history</b>.</li>
              <li>Untick photos and videos. Set the format to <b>JSON</b>, then press <b>Export</b>.</li>
              <li>Drop the <b>result.json</b> file below. You can add one file for each channel.</li>
            </ol>
            <p className="mt-3 text-muted-foreground">A channel that blocks saving cannot be exported, and this app does not work around that.</p>
          </details>
          {profile.demo_mode ? <div className="flex flex-wrap items-center gap-3 text-sm"><span>Real messages can only be imported in Live Mode.</span><DemoButton on={false} label="Switch to Live Mode" /></div> : <TelegramExport usernames={usernames} />}
        </Panel>
        {sources.length > 0 && <ImportedSources sources={sources} />}
        <h2 className="flex flex-wrap items-center gap-3 pt-3 text-lg font-bold tracking-tight">Your bot <StatusBadge value={!bot ? "Disconnected" : linked ? "Connected" : "Waiting for you"} /></h2>
        {!bot && (
          <Panel title="Connect your bot">
            <ol className="mb-5 list-decimal space-y-2 pl-5 text-sm">
              <li>Open <a href="https://t.me/BotFather" target="_blank" rel="noreferrer" className="font-medium text-brand underline">BotFather</a> in Telegram and send <b>/newbot</b>.</li>
              <li>Give it any name, then a username that ends in &quot;bot&quot;.</li>
              <li>Copy the token BotFather gives you and paste it below. Do not send it to anyone.</li>
            </ol>
            <ConnectBot />
          </Panel>
        )}
        {bot && !linked && (
          <Panel title={`Link @${bot.username} to you`} action={<DisconnectBot id={bot.id} />}>
            <p className="mb-4 text-sm">Open the bot and press <b>Start</b>. After that it only listens to you.</p>
            <div className="flex flex-wrap gap-2">
              <Button asChild><a href={`https://t.me/${bot.username}?start=${bot.link_code}`} target="_blank" rel="noreferrer"><ExternalLink />Open the bot</a></Button>
              <RefreshButton>I pressed Start</RefreshButton>
            </div>
          </Panel>
        )}
        {bot && linked && (
          <Panel title="Forward a listing" action={<DisconnectBot id={bot.id} />}>
            <p className="text-sm">In Telegram, forward a listing to <a href={`https://t.me/${bot.username}`} target="_blank" rel="noreferrer" className="font-medium text-brand underline">@{bot.username}</a>. It is saved in seconds, with the channel name and the original link. Photos are not saved.</p>
            <p className="mt-2 text-[13px] text-muted-foreground">{bot.last_received_at ? `Last message ${formatDateTime(bot.last_received_at)}` : "No messages yet"}{bot.import_id && <> · <Link href={`/master?import=${bot.import_id}`} className="underline">View forwarded listings</Link></>}</p>
          </Panel>
        )}
        {bot && (
          <Panel title="Channels">
            <p className="mb-4 text-sm">New posts can be saved by themselves if the channel&apos;s admin adds your bot. Send them this message to ask.</p>
            <p className="mb-3 rounded-lg border bg-background p-3 text-sm whitespace-pre-line text-muted-foreground">{invite}</p>
            <CopyInvite text={invite!} />
            {channels.data!.length > 0 && (
              <ul className="mt-5 divide-y border-t">
                {channels.data!.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3 text-sm last:pb-0">
                    <div className="min-w-0">
                      <p className="flex items-center gap-2 font-medium">{c.import_id ? <Link href={`/master?import=${c.import_id}`} className="hover:underline">{c.title}</Link> : c.title}<StatusBadge value={LIGHT[c.status]} /></p>
                      <p className="text-[13px] text-muted-foreground">{c.status === "Allowed" ? `Allowed by ${c.allowed_by}, ${formatDate(c.allowed_on)} · ${(c.import_jobs?.added ?? 0).toLocaleString()} saved${c.last_post_at ? `, last post ${formatDateTime(c.last_post_at)}` : ""}` : STATUS[c.status]}</p>
                    </div>
                    <div className="flex gap-2">
                      {(c.status === "Waiting" || c.status === "Paused") && <AllowChannel id={c.id} title={c.title} by={c.allowed_by} />}
                      {c.status === "Allowed" && <PauseChannel id={c.id} />}
                      <ForgetChannel id={c.id} title={c.title} count={c.import_jobs?.added ?? 0} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        )}
        <h2 className="flex flex-wrap items-center gap-3 pt-3 text-lg font-bold tracking-tight">Your Telegram account <StatusBadge value="Not available" /></h2>
        <Panel><p className="text-sm">Signing in with your own account, so the app could read every channel you joined, is not built. <a href="https://telegram.org/tos/content-licensing" target="_blank" rel="noreferrer" className="text-brand underline">Telegram&apos;s terms</a> only allow channel content to be used the ordinary way, or as its owners agreed, and an account that collects it can be limited. Exports and your bot cover the channels that agreed.</p></Panel>
      </div>
    </>
  );
}
