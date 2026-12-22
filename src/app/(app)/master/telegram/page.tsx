import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { AllowChannel, ConnectBot, CopyInvite, DisconnectBot, ForgetChannel, PauseChannel, RefreshButton } from "@/components/master/telegram";
import { PageHeader, Panel } from "@/components/shared/display";
import { Button } from "@/components/ui/button";
import { formatDate, formatDateTime } from "@/lib/format";
import { requireUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Telegram" };
const STATUS: Record<string, string> = { Waiting: "Waiting for your approval. Nothing is saved yet.", Paused: "Paused. New posts are not saved.", Removed: "The bot was taken out of this channel." };

export default async function TelegramPage() {
  const { supabase } = await requireUser();
  const [bots, channels] = await Promise.all([
    supabase.from("telegram_bots").select("id, username, link_code, owner_chat_id, import_id, last_received_at").maybeSingle(),
    supabase.from("telegram_channels").select("*, import_jobs(added, updated)").order("created_at", { ascending: false }),
  ]);
  if (bots.error ?? channels.error) throw new Error((bots.error ?? channels.error)!.message);
  const bot = bots.data;
  const linked = Boolean(bot?.owner_chat_id);
  const invite = bot && `Salam, saya nak minta izin simpan listing dari channel ni dalam sistem carian peribadi saya, supaya senang saya padankan dengan buyer. Untuk kegunaan saya sendiri sahaja, tak dikongsi atau diiklankan tanpa izin.\n\nKalau setuju, boleh tambah bot @${bot.username} sebagai admin channel. Bot ni tak perlu apa-apa kuasa, jadi semua pilihan boleh ditutup. Bila-bila masa nak berhenti, buang je bot tu dan saya akan padam listing yang disimpan.`;
  return (
    <>
      <PageHeader title="Telegram" description="Send listings from Telegram straight into your Master List with your own bot." />
      <div className="space-y-5">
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
                      <p className="truncate font-medium">{c.import_id ? <Link href={`/master?import=${c.import_id}`} className="hover:underline">{c.title}</Link> : c.title}</p>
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
        <p className="text-[13px] text-muted-foreground">This app does not sign in to your Telegram account or copy whole channels, because <a href="https://telegram.org/tos/content-licensing" target="_blank" rel="noreferrer" className="underline">Telegram&apos;s terms</a> do not allow it.</p>
      </div>
    </>
  );
}
